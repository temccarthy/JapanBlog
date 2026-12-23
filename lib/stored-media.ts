import { del, list } from "@vercel/blob";
import { eq, inArray, or, sql } from "drizzle-orm";
import { db, rawSql } from "@/lib/db";
import { asNeonDbError } from "@/lib/db-error";
import { photos, videos } from "@/lib/db/schema";
import {
  selectOrphans,
  selectUnusedPhotos,
  sweepRefusal,
  type OrphanSelection,
  type StoredBlob,
  type UnusedPhoto,
} from "@/lib/orphan-blobs";

// Owns the `photos` and `videos` rows and the files in Vercel Blob, from
// storing to deletion (024-architecture-deepening-2/plan.md Part C). Which
// post shows what, and in which order, is lib/media-attachments.ts.
//
// A plain module with no author check of its own: never re-export it
// through a "use server" file. Also used by the hand-run scripts.

export type StoredPhoto = typeof photos.$inferSelect;
export type StoredVideo = typeof videos.$inferSelect;
export type MediaRef = { photoId: string | null; videoId: string | null };

// --- Storing ---

// Runs the insert; on a 23505 unique violation runs findExisting() instead.
// Two near-simultaneous uploads of the exact same new file (or the same link
// pasted into a second post/gallery) can both pass the caller's lookup
// before either has inserted — the UNIQUE constraint is what actually
// closes that race. Losing it isn't a real error: another request of the
// same thing just won, so use that row instead of failing this one. If
// nothing is found, the 23505 was something else: rethrow it.
async function getOrCreate<T>(
  insert: () => Promise<T>,
  findExisting: () => Promise<T | undefined>,
): Promise<T> {
  try {
    return await insert();
  } catch (error) {
    if (asNeonDbError(error)?.code === "23505") {
      const existing = await findExisting();
      if (existing) return existing;
    }
    throw error;
  }
}

// The row for these bytes. Its blobUrl differs from the one passed in when
// an identical file was already stored: that row wins.
export function storeUpload(upload: {
  blobUrl: string;
  thumbUrl: string;
  contentHash: string;
}): Promise<StoredPhoto> {
  const { blobUrl, thumbUrl, contentHash } = upload;
  return getOrCreate(
    async () => (await db.insert(photos).values({ blobUrl, thumbUrl, contentHash }).returning())[0],
    async () => (await db.select().from(photos).where(eq(photos.contentHash, contentHash)))[0],
  );
}

export function storeOutsideImage(sourceUrl: string): Promise<StoredPhoto> {
  return getOrCreate(
    async () => (await db.insert(photos).values({ sourceUrl }).returning())[0],
    async () => (await db.select().from(photos).where(eq(photos.sourceUrl, sourceUrl)))[0],
  );
}

export function storeVideo(youtubeId: string): Promise<StoredVideo> {
  return getOrCreate(
    async () => (await db.insert(videos).values({ youtubeId }).returning())[0],
    async () => (await db.select().from(videos).where(eq(videos.youtubeId, youtubeId)))[0],
  );
}

// --- Deleting what nothing uses ---

// Batched, 100 URLs per request, rather than one request per file.
async function deleteFiles(urls: string[]): Promise<void> {
  for (let i = 0; i < urls.length; i += 100) {
    await del(urls.slice(i, i + 100));
  }
}

// Same, but a failure is only logged and the rest still go: the daily
// cleanup removes whatever is left.
export async function tryDeleteFiles(urls: string[]): Promise<void> {
  for (let i = 0; i < urls.length; i += 100) {
    try {
      await deleteFiles(urls.slice(i, i + 100));
    } catch (error) {
      console.error("Failed to delete stored files:", error);
    }
  }
}

// `remove` is one DELETE that already leaves out rows in use. It can still
// be refused (23503): an attach that committed while the DELETE was waiting
// on it isn't seen by the DELETE's own check, but the foreign key has no
// cascade, so the database stops it. That row is in use. One refusal
// undoes the whole statement, so go one row at a time and skip the refused.
async function deleteUnused<T>(
  ids: string[],
  remove: (ids: string[]) => Promise<T[]>,
): Promise<T[]> {
  if (ids.length === 0) return [];
  try {
    return await remove(ids);
  } catch (error) {
    if (asNeonDbError(error)?.code !== "23503") throw error;
    if (ids.length === 1) return [];
    const removed: T[] = [];
    for (const id of ids) removed.push(...(await deleteUnused([id], remove)));
    return removed;
  }
}

// Deletes the photos among `ids` that no post or gallery uses, and returns
// the URLs of the files they stored here. An outside image stores none: its
// sourceUrl isn't ours and must never reach del()
// (016-external-images/plan.md §2).
async function deleteUnusedPhotoRows(ids: string[]): Promise<{ count: number; urls: string[] }> {
  const rows = await deleteUnused(ids, async (batch) => {
    const deleted = await rawSql`
      DELETE FROM photos
      WHERE id = ANY(${batch}::uuid[])
        AND NOT EXISTS (SELECT 1 FROM post_media WHERE post_media.photo_id = photos.id)
      RETURNING blob_url, thumb_url
    `;
    return deleted as { blob_url: string | null; thumb_url: string | null }[];
  });
  return {
    count: rows.length,
    urls: rows
      .flatMap((row) => [row.blob_url, row.thumb_url])
      .filter((url): url is string => url !== null),
  };
}

// A photo or video can be used by any number of posts and galleries
// (010-galleries/plan.md §1b), so letting go of it only deletes it once
// nothing else uses it. Call after removing its post_media row(s).
//
// Rows first, then files: a failed file delete leaves a hidden file for the
// daily cleanup, never a row pointing at a file that's gone. A video stores
// no file, only its row.
export async function release(refs: MediaRef[]): Promise<void> {
  const photoIds = refs.flatMap((ref) => (ref.photoId ? [ref.photoId] : []));
  const videoIds = refs.flatMap((ref) => (ref.videoId ? [ref.videoId] : []));

  const { urls } = await deleteUnusedPhotoRows(photoIds);
  await tryDeleteFiles(urls);

  await deleteUnused(
    videoIds,
    (batch) => rawSql`
      DELETE FROM videos
      WHERE id = ANY(${batch}::uuid[])
        AND NOT EXISTS (SELECT 1 FROM post_media WHERE post_media.video_id = videos.id)
      RETURNING id
    `,
  );
}

// --- The daily cleanup ---

export async function listAllBlobs(): Promise<StoredBlob[]> {
  const blobs: StoredBlob[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ cursor, limit: 1000 });
    blobs.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return blobs;
}

// A day, not an hour: unattended, so it leaves a wide margin past any
// upload that's still on its way to being saved.
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ReclaimPlan {
  blobs: StoredBlob[];
  referencedCount: number;
  // Uploaded photos no post or gallery uses, with their files.
  unused: UnusedPhoto[];
  // Files no photo row points at.
  orphans: OrphanSelection;
  // Why this is too much to delete unattended, or null.
  refusal: string | null;
}

// What a cleanup would delete right now. Deletes nothing.
//
// Files are listed before the rows are read, so a file whose row is written
// in between counts as referenced. orphanMinAgeMs is only for unreferenced
// files; an unused photo always has to be a day old.
export async function planReclaim(
  now: Date,
  { orphanMinAgeMs = DAY_MS }: { orphanMinAgeMs?: number } = {},
): Promise<ReclaimPlan> {
  const blobs = await listAllBlobs();
  const rows = await db
    .select({
      id: photos.id,
      blobUrl: photos.blobUrl,
      thumbUrl: photos.thumbUrl,
      attached: sql<boolean>`EXISTS (SELECT 1 FROM post_media WHERE post_media.photo_id = "photos"."id")`,
    })
    .from(photos);

  const referenced = new Set(
    rows
      .flatMap((row) => [row.blobUrl, row.thumbUrl])
      .filter((url): url is string => url !== null),
  );
  const orphans = selectOrphans(blobs, referenced, now, orphanMinAgeMs);
  const unused = selectUnusedPhotos(rows, blobs, now, DAY_MS);
  return {
    blobs,
    referencedCount: referenced.size,
    unused,
    orphans,
    refusal: sweepRefusal(
      blobs.length,
      referenced.size,
      orphans.candidates.length,
      unused.reduce((n, photo) => n + photo.files.length, 0),
    ),
  };
}

// Re-checks the DB for exactly these URLs right before deleting, in case a
// row landed after the first read, then deletes the rest. Returns how many
// were deleted.
async function deleteUnreferenced(urls: string[]): Promise<number> {
  const nowReferenced = new Set<string>();
  for (let i = 0; i < urls.length; i += 200) {
    const chunk = urls.slice(i, i + 200);
    const hits = await db
      .select({ blobUrl: photos.blobUrl, thumbUrl: photos.thumbUrl })
      .from(photos)
      .where(or(inArray(photos.blobUrl, chunk), inArray(photos.thumbUrl, chunk)));
    for (const h of hits) {
      if (h.blobUrl) nowReferenced.add(h.blobUrl);
      if (h.thumbUrl) nowReferenced.add(h.thumbUrl);
    }
  }

  const toDelete = urls.filter((url) => !nowReferenced.has(url));
  await deleteFiles(toDelete);
  return toDelete.length;
}

// Deletes what a plan lists, whatever its refusal says: check that first.
// The unused photos' rows go before any file, each re-checked as it goes,
// so one that has been used since the plan is kept.
export async function carryOutReclaim(
  plan: ReclaimPlan,
): Promise<{ photos: number; files: number }> {
  const { count, urls } = await deleteUnusedPhotoRows(plan.unused.map((photo) => photo.id));
  const files = await deleteUnreferenced([
    ...urls,
    ...plan.orphans.candidates.map((blob) => blob.url),
  ]);
  return { photos: count, files };
}

// The daily backstop for every way an upload can end up unused: the tab
// closing between upload and save, one of a photo's two uploads failing, a
// save that errors, a file delete that fails after its row is gone, a photo
// row left attached to nothing.
export async function reclaim(now: Date): Promise<void> {
  const plan = await planReclaim(now);
  if (plan.refusal) throw new Error(`Stored photo cleanup refused: ${plan.refusal}`);
  if (plan.unused.length === 0 && plan.orphans.candidates.length === 0) return;

  const deleted = await carryOutReclaim(plan);
  console.log(
    `Stored photo cleanup deleted ${deleted.photos} unused photo(s) and ${deleted.files} file(s).`,
  );
}
