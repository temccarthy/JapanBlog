import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { del } from "@vercel/blob";
import { db, rawSql } from "@/lib/db";
import { asNeonDbError } from "@/lib/db-error";
import { photos, postMedia, posts, videos } from "@/lib/db/schema";
import { parseYouTubeId } from "@/lib/youtube";
import {
  photoDisplayUrls,
  reconcileMediaOrder,
  type MediaItem,
  type MediaOrderChange,
} from "@/lib/media";
import { remapPhotoLinks } from "@/lib/photo-link";
import {
  describeFetchFailure,
  fetchExternalImage,
  parseExternalImageUrl,
} from "@/lib/external-image";

// Every way of adding media to, or removing it from, a post/gallery lives
// here (017-architecture-deepening/plan.md Part A): get-or-create the
// photo/video row, the "already attached to this post" guard, the next
// position, and orphan cleanup after a removal. Callers never see any of it.
//
// Deliberately a plain module, not "use server": every export of a "use
// server" file is a callable endpoint, and none of these functions has an
// author check of its own. The Server Actions in lib/actions/ are the thin
// wrappers that call requireAuthor() first. Never re-export anything from
// here through a "use server" file.

export type AttachSource =
  | { kind: "upload"; blobUrl: string; thumbUrl: string; contentHash: string }
  | { kind: "photo"; photoId: string }
  | { kind: "youtube"; url: string }
  | { kind: "external"; url: string };

export type AttachResult =
  | { ok: true; item: MediaItem }
  // An existing photo was deleted between the caller's lookup and this attach.
  | { ok: false; reason: "gone" }
  // A bad link, not an image, etc. `error` is safe to show the author.
  | { ok: false; reason: "rejected"; error: string };

function assertVercelBlobUrl(blobUrl: string) {
  const { hostname } = new URL(blobUrl);
  // Matches the suffix @vercel/blob's own SDK uses internally to validate
  // blob URLs — anything else can't have come from our upload pipeline, so
  // this is tampering, not author feedback, and throws.
  if (!hostname.endsWith(".blob.vercel-storage.com")) {
    throw new Error("Invalid blob URL.");
  }
}

// Computed in the same statement as the insert (rather than a separate
// SELECT MAX(position) beforehand) so two near-simultaneous attaches to the
// same post/gallery can't both read the same max and land on the same
// position — each INSERT sees the effect of any row already committed.
// Generalized over which FK column it sets (012-video-support/plan.md §4):
// exactly one of photoId/videoId is ever passed. Returns the post_media
// row's own id (the attachment id) alongside position — that id, not the
// photo's/video's own id, is what the client keys reorder/delete/drag-and-
// drop on (plan.md §2).
async function attachAtNextPosition(
  postId: string,
  item: { photoId: string } | { videoId: string },
): Promise<{ id: string; position: number }> {
  const [row] = await db
    .insert(postMedia)
    .values({
      postId,
      ...item,
      position: sql<number>`(
        SELECT COALESCE(MAX(${postMedia.position}), -1) + 1
        FROM ${postMedia}
        WHERE ${postMedia.postId} = ${postId}
      )`,
    })
    .returning({ id: postMedia.id, position: postMedia.position });
  return row;
}

// The only way a post_media row is inserted, so every source gets the guard
// by construction. post_media has no (post_id, photo_id) or (post_id,
// video_id) uniqueness, so this check is the only thing stopping the same
// photo/video attaching to a post twice; the existing attachment is
// returned instead, and MediaManager skips an id it already holds.
async function attachOnce(
  postId: string,
  ref: { photoId: string } | { videoId: string },
): Promise<{ id: string; position: number }> {
  const [existing] = await db
    .select({ id: postMedia.id, position: postMedia.position })
    .from(postMedia)
    .where(
      and(
        eq(postMedia.postId, postId),
        "photoId" in ref
          ? eq(postMedia.photoId, ref.photoId)
          : eq(postMedia.videoId, ref.videoId),
      ),
    );
  return existing ?? attachAtNextPosition(postId, ref);
}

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

// Builds the photo MediaItem for an attachment from a `photos` row — via
// photoDisplayUrls, the one place its nullable storage columns turn into a
// browser URL (016-external-images/plan.md §2).
function photoMediaItem(
  photo: typeof photos.$inferSelect,
  attachment: { id: string; position: number },
): MediaItem {
  const display = photoDisplayUrls(photo);
  if (!display) throw new Error(`Photo ${photo.id} has neither a blob nor a source URL.`);
  return {
    type: "photo",
    id: attachment.id,
    photoId: photo.id,
    ...display,
    position: attachment.position,
  };
}

// No revalidatePath anywhere in here: revalidating the path a Server Action
// was called from triggers Next's "update the UI immediately" behavior — an
// automatic re-reconciliation of the live view that fights MediaManager's
// own client-owned state (it applies these results directly) and was the
// actual source of a hydration-mismatch warning.
export async function attach(postId: string, source: AttachSource): Promise<AttachResult> {
  switch (source.kind) {
    case "upload": {
      assertVercelBlobUrl(source.blobUrl);
      assertVercelBlobUrl(source.thumbUrl);
      const { blobUrl, thumbUrl, contentHash } = source;
      const photo = await getOrCreate(
        async () => (await db.insert(photos).values({ blobUrl, thumbUrl, contentHash }).returning())[0],
        async () => (await db.select().from(photos).where(eq(photos.contentHash, contentHash)))[0],
      );
      // Lost the race to a byte-identical upload (the same file picked
      // twice in one selection, or in two tabs at once — both missed
      // findPhotoByHash before either saved). The existing row wins and
      // these just-uploaded copies would otherwise sit in Blob unreferenced.
      // Nothing else knows these URLs, so deleting them can't break a page.
      if (photo.blobUrl !== blobUrl) {
        await del([blobUrl, thumbUrl]).catch((error) =>
          console.error("Failed to delete duplicate upload's blobs:", error),
        );
      }
      const attachment = await attachOnce(postId, { photoId: photo.id });
      return { ok: true, item: photoMediaItem(photo, attachment) };
    }

    case "photo": {
      // A missing photo is an expected race (the caller's lookup and this
      // attach aren't atomic, so a delete that orphaned the photo in between
      // is possible), reported as a result rather than thrown: a thrown
      // error reaches the browser as an opaque production "Server
      // Components render" failure (React error #441).
      const [photo] = await db.select().from(photos).where(eq(photos.id, source.photoId));
      if (!photo) return { ok: false, reason: "gone" };
      const attachment = await attachOnce(postId, { photoId: photo.id });
      return { ok: true, item: photoMediaItem(photo, attachment) };
    }

    case "youtube": {
      // parseYouTubeId is re-run here, server-side, as the actual authority;
      // the editor's own client-side check is only for immediate feedback
      // before any network round trip (012-video-support/plan.md §4).
      const youtubeId = parseYouTubeId(source.url);
      if (!youtubeId) {
        return {
          ok: false,
          reason: "rejected",
          error: "That doesn't look like a YouTube video link.",
        };
      }
      const video = await getOrCreate(
        async () => (await db.insert(videos).values({ youtubeId }).returning())[0],
        async () => (await db.select().from(videos).where(eq(videos.youtubeId, youtubeId)))[0],
      );
      const attachment = await attachOnce(postId, { videoId: video.id });
      return {
        ok: true,
        item: {
          type: "video",
          id: attachment.id,
          videoId: video.id,
          youtubeId: video.youtubeId,
          position: attachment.position,
        },
      };
    }

    case "external": {
      // An external image is a Photo whose bytes stay at sourceUrl
      // (016-external-images/plan.md §4). The fetch here is the actual "is
      // this really an image" authority (the editor's own check is only "is
      // it an http(s) URL"); the body is discarded, since only the check
      // matters at add time.
      const url = parseExternalImageUrl(source.url);
      if (!url) {
        return { ok: false, reason: "rejected", error: describeFetchFailure("invalid-url") };
      }
      const sourceUrl = url.href;

      const result = await fetchExternalImage(sourceUrl);
      if (!result.ok) {
        return { ok: false, reason: "rejected", error: describeFetchFailure(result.reason) };
      }

      const photo = await getOrCreate(
        async () => (await db.insert(photos).values({ sourceUrl }).returning())[0],
        async () => (await db.select().from(photos).where(eq(photos.sourceUrl, sourceUrl)))[0],
      );
      const attachment = await attachOnce(postId, { photoId: photo.id });
      return { ok: true, item: photoMediaItem(photo, attachment) };
    }
  }
}

const MAX_ORDER_TRIES = 3;

// The one place media order changes (017-architecture-deepening/plan.md
// Part C). Body links `[caption](photo:N)` are positional, so the stored body
// is renumbered in the same statement that reorders or removes the media:
// stored body and stored order can't drift, whatever the editor does or skips.
//
// The statement is gated on the posts.revision it read. If a save landed in
// between, nothing in it writes (the remap was computed against a body that
// is no longer there) and we re-read and try again. A change that doesn't
// touch the body doesn't bump the revision (015: media-only changes don't
// cause edit conflicts); one that does counts as a content save, so other
// tabs see the newer revision. Data-modifying CTEs all run to completion and
// share one snapshot, so the three sub-statements land together or not at all.
async function changeOrder(
  postId: string,
  nextOrder: (current: string[]) => string[],
  removeId?: string,
): Promise<MediaOrderChange | null> {
  for (let attempt = 0; attempt < MAX_ORDER_TRIES; attempt++) {
    const [[post], attached] = await Promise.all([
      db.select({ body: posts.body, revision: posts.revision }).from(posts).where(eq(posts.id, postId)),
      db
        .select({ id: postMedia.id })
        .from(postMedia)
        .where(eq(postMedia.postId, postId))
        // Same order getPostMedia reads, so "photo N" means the same item.
        .orderBy(asc(postMedia.position), asc(postMedia.id)),
    ]);
    if (!post) return null;
    const current = attached.map((row) => row.id);

    if (removeId !== undefined && !current.includes(removeId)) {
      return {
        previousOrder: current,
        order: current,
        body: post.body,
        revision: post.revision,
        basedOn: post.revision,
      };
    }

    const order = nextOrder(current);
    const { body: next } = remapPhotoLinks(post.body, current, order);
    const bump = next !== post.body ? 1 : 0;

    const rows = await rawSql`
      WITH gate AS (
        UPDATE posts
        SET body = ${next},
            revision = revision + ${bump}::int,
            updated_at = CASE WHEN ${bump}::int = 1 THEN now() ELSE updated_at END
        WHERE id = ${postId} AND revision = ${post.revision}
        RETURNING revision
      ),
      moved AS (
        UPDATE post_media AS pm
        SET position = v.ord - 1
        FROM unnest(${order}::uuid[]) WITH ORDINALITY AS v(id, ord)
        WHERE pm.id = v.id AND pm.post_id = ${postId} AND EXISTS (SELECT 1 FROM gate)
      ),
      removed AS (
        DELETE FROM post_media
        WHERE id = ${removeId ?? null}::uuid AND post_id = ${postId} AND EXISTS (SELECT 1 FROM gate)
        RETURNING photo_id, video_id
      )
      SELECT (SELECT revision FROM gate) AS revision,
             (SELECT photo_id FROM removed) AS photo_id,
             (SELECT video_id FROM removed) AS video_id
    `;
    const result = rows[0] as
      | { revision: number | null; photo_id: string | null; video_id: string | null }
      | undefined;
    // A save landed since we read: go round again.
    if (!result || result.revision === null) continue;

    if (removeId !== undefined) {
      await release([{ photoId: result.photo_id, videoId: result.video_id }]);
    }
    return {
      previousOrder: current,
      order,
      body: next,
      revision: result.revision,
      basedOn: post.revision,
    };
  }
  throw new Error("Couldn't update the photo order, try again.");
}

// `requested` is made safe against what's stored (see reconcileMediaOrder).
// No revalidatePath, for the reason given above `attach`.
export async function reorder(
  postId: string,
  requested: string[],
): Promise<MediaOrderChange | null> {
  return changeOrder(postId, (current) => reconcileMediaOrder(current, requested));
}

// Removes one item from this post/gallery's media list — the underlying
// Photo/Video (and its blob, for a photo) is only actually deleted once
// nothing references it anymore (010-galleries/plan.md §4,
// 012-video-support/plan.md §3), since the same photo/video can be shared
// by other posts/galleries. Keyed on the post_media row id (the attachment),
// not the photo's/video's own id (012-video-support/plan.md §2). The remaining
// items' positions are compacted to 0..n-1 in the same statement that
// renumbers the body's links (changeOrder). No revalidatePath,
// for the reason given above `attach`.
export async function detach(
  postId: string,
  attachmentId: string,
): Promise<MediaOrderChange | null> {
  return changeOrder(
    postId,
    (current) => current.filter((id) => id !== attachmentId),
    attachmentId,
  );
}

// Deletes a post/gallery along with whatever media only it was using.
// Returns the deleted row's kind, or null if no row matched.
export async function deletePostWithMedia(postId: string): Promise<{ kind: string } | null> {
  const refs = await db
    .select({ photoId: postMedia.photoId, videoId: postMedia.videoId })
    .from(postMedia)
    .where(eq(postMedia.postId, postId));

  // Row delete cascades to its post_media rows (schema FK) — the
  // underlying Photo/Video rows (and Photo blobs) are only actually
  // removed if nothing else still references them (release,
  // 010-galleries/plan.md §4, 012-video-support/plan.md §3), since the
  // same photo/video can be shared by other posts/galleries. The post row
  // goes first and cleanup after, so a failed cleanup only ever strands an
  // unreferenced photo, never a post without its media.
  const [deleted] = await db
    .delete(posts)
    .where(eq(posts.id, postId))
    .returning({ kind: posts.kind });

  await release(refs);
  return deleted ?? null;
}

async function release(refs: { photoId: string | null; videoId: string | null }[]) {
  await derefPhotos(refs.flatMap((r) => (r.photoId ? [r.photoId] : [])));
  await derefVideos(refs.flatMap((r) => (r.videoId ? [r.videoId] : [])));
}

// A Photo can be referenced by any number of posts/galleries at once
// (010-galleries/plan.md §1b), so deleting a post_media row doesn't mean
// the underlying Photo should go — only when nothing references it
// anymore. Call this after removing the post_media row(s) for some
// photoIds (by cascade, via a post/gallery delete, or explicitly, via a
// single-photo delete) to clean up any that are now orphaned.
async function derefPhotos(photoIds: string[]) {
  if (photoIds.length === 0) return;

  const stillReferenced = await db
    .select({ photoId: postMedia.photoId })
    .from(postMedia)
    .where(inArray(postMedia.photoId, photoIds));
  const referencedIds = new Set(stillReferenced.map((row) => row.photoId));

  const orphanedIds = photoIds.filter((id) => !referencedIds.has(id));
  if (orphanedIds.length === 0) return;

  const orphanedPhotos = await db
    .select({ id: photos.id, blobUrl: photos.blobUrl, thumbUrl: photos.thumbUrl })
    .from(photos)
    .where(inArray(photos.id, orphanedIds));

  // DB rows first, then blobs: if a blob delete fails after this, only a hidden blob is
  // orphaned, versus a DB row still pointing at an already-deleted blobUrl.
  await db.delete(photos).where(inArray(photos.id, orphanedIds));

  // An external image's bytes live at its source, not in our Blob store —
  // there's nothing of ours to delete for it (016-external-images/plan.md
  // §2), and its sourceUrl must never reach del().
  const blobUrls = orphanedPhotos.flatMap((photo) =>
    [photo.blobUrl, photo.thumbUrl].filter((url): url is string => url !== null),
  );
  // Batched, 100 URLs per request, rather than one request per file:
  // deleting a big post used to fire every delete at once. A failure is
  // only logged; the daily orphan sweep (lib/orphan-blob-sweep.ts)
  // removes whatever is left.
  for (let i = 0; i < blobUrls.length; i += 100) {
    try {
      await del(blobUrls.slice(i, i + 100));
    } catch (error) {
      console.error("Failed to delete blobs for orphaned photos:", error);
    }
  }
}

// Same shape as derefPhotos, minus the Blob deletion — a Video owns no
// bytes of its own (012-video-support/plan.md §3), so cleaning up an
// orphaned one is just the `videos` row.
async function derefVideos(videoIds: string[]) {
  if (videoIds.length === 0) return;

  const stillReferenced = await db
    .select({ videoId: postMedia.videoId })
    .from(postMedia)
    .where(inArray(postMedia.videoId, videoIds));
  const referencedIds = new Set(stillReferenced.map((row) => row.videoId));

  const orphanedIds = videoIds.filter((id) => !referencedIds.has(id));
  if (orphanedIds.length === 0) return;

  await db.delete(videos).where(inArray(videos.id, orphanedIds));
}
