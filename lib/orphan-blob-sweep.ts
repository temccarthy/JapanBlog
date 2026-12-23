import { del, list } from "@vercel/blob";
import { inArray, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { photos } from "@/lib/db/schema";
import { selectOrphans, sweepRefusal, type StoredBlob } from "@/lib/orphan-blobs";

// The I/O half of orphan cleanup (selection rules: lib/orphan-blobs.ts).
// Used by the daily cron and by scripts/delete-orphan-blobs.ts.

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

export async function referencedBlobUrls(): Promise<Set<string>> {
  const rows = await db.select({ blobUrl: photos.blobUrl, thumbUrl: photos.thumbUrl }).from(photos);
  const urls = new Set<string>();
  for (const r of rows) {
    if (r.blobUrl) urls.add(r.blobUrl);
    if (r.thumbUrl) urls.add(r.thumbUrl);
  }
  return urls;
}

// Re-checks the DB for exactly these URLs right before deleting, in case a
// row landed after the first read, then deletes the rest. Returns how many
// were deleted.
export async function deleteUnreferenced(urls: string[]): Promise<number> {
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

  const toDelete = urls.filter((u) => !nowReferenced.has(u));
  for (let i = 0; i < toDelete.length; i += 100) {
    await del(toDelete.slice(i, i + 100));
  }
  return toDelete.length;
}

// A day, not an hour: unattended, so it leaves a wide margin past any
// upload that's still on its way to being saved.
const SWEEP_MIN_AGE_MS = 24 * 60 * 60 * 1000;

// The daily backstop for every way an upload can end up unreferenced: the
// tab closing between upload and save, one of a photo's two uploads
// failing, a save that errors, a Blob delete that fails after its row is
// gone. Listing comes before the DB read, so a blob whose row is written
// in between counts as referenced.
export async function sweepOrphanBlobs(now: Date): Promise<number> {
  const blobs = await listAllBlobs();
  const referenced = await referencedBlobUrls();
  const { candidates } = selectOrphans(blobs, referenced, now, SWEEP_MIN_AGE_MS);

  const refusal = sweepRefusal(blobs.length, referenced.size, candidates.length);
  if (refusal) throw new Error(`Orphan blob sweep refused: ${refusal}`);
  if (candidates.length === 0) return 0;

  const deleted = await deleteUnreferenced(candidates.map((b) => b.url));
  console.log(`Orphan blob sweep deleted ${deleted} blob(s).`);
  return deleted;
}
