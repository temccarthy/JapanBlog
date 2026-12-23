// Pure selection logic for the stored-photo cleanup: no DB, no network, so
// it can be unit tested. The I/O half (listing, DB lookups, deleting) is
// lib/stored-media.ts.
//
// An orphan is a blob no `photos` row points at (blob_url or thumb_url).
// The `photos` table is the only place blob URLs are stored: no other
// column holds one, and post/comment bodies never embed them.

export interface StoredBlob {
  url: string;
  pathname: string;
  size: number;
  uploadedAt: Date;
}

// The media session's upload paths, `<postId>/<jobId>[-thumb].jpg`, plus the
// random suffix Blob adds (addRandomSuffix in app/api/photos/upload).
// Only these are ever eligible for deletion: anything else in the store
// wasn't put there by the upload pipeline, so it's reported, not touched.
export const UPLOAD_PATH = /^([A-Za-z0-9]{8})\/([0-9a-f-]{36})(-thumb)?-[A-Za-z0-9]+\.jpg$/;

export interface OrphanSelection {
  unreferenced: StoredBlob[];
  // Unreferenced but younger than minAgeMs: an upload lands in Blob before
  // insertPhoto writes its row, so it may simply not have saved yet.
  tooNew: StoredBlob[];
  // Unreferenced but not an upload path.
  unknownShape: StoredBlob[];
  // Safe to delete.
  candidates: StoredBlob[];
}

export function selectOrphans(
  blobs: StoredBlob[],
  referencedUrls: ReadonlySet<string>,
  now: Date,
  minAgeMs: number,
): OrphanSelection {
  const unreferenced = blobs.filter((b) => !referencedUrls.has(b.url));
  const tooNew: StoredBlob[] = [];
  const unknownShape: StoredBlob[] = [];
  const candidates: StoredBlob[] = [];
  for (const b of unreferenced) {
    if (!UPLOAD_PATH.test(b.pathname)) unknownShape.push(b);
    else if (now.getTime() - b.uploadedAt.getTime() < minAgeMs) tooNew.push(b);
    else candidates.push(b);
  }
  return { unreferenced, tooNew, unknownShape, candidates };
}

export interface UnusedPhoto {
  id: string;
  files: StoredBlob[];
}

// Uploaded photos that no post or gallery uses. Photo rows have no date of
// their own, so a photo is as old as its newest file; one with a file
// missing from the listing has no known age and is left alone. An outside
// image stores nothing here, so an unused one costs nothing and is ignored.
export function selectUnusedPhotos(
  photos: { id: string; blobUrl: string | null; thumbUrl: string | null; attached: boolean }[],
  blobs: StoredBlob[],
  now: Date,
  minAgeMs: number,
): UnusedPhoto[] {
  const byUrl = new Map(blobs.map((blob) => [blob.url, blob]));
  const unused: UnusedPhoto[] = [];
  for (const { id, blobUrl, thumbUrl, attached } of photos) {
    if (attached || blobUrl === null) continue;
    const urls = thumbUrl === null ? [blobUrl] : [blobUrl, thumbUrl];
    const files = urls.flatMap((url) => byUrl.get(url) ?? []);
    const oldEnough = files.every(
      (file) =>
        UPLOAD_PATH.test(file.pathname) &&
        now.getTime() - file.uploadedAt.getTime() >= minAgeMs,
    );
    if (files.length === urls.length && oldEnough) unused.push({ id, files });
  }
  return unused;
}

// The unattended sweep refuses to run when the numbers look like a misread
// rather than a few stray uploads: no photo URLs at all (wrong or empty
// database), or more than a quarter of the store about to go. A real
// backlog that size gets cleared by hand with scripts/delete-orphan-blobs.ts.
// Unused photos' files count too, which also covers a misread post_media:
// every photo would look unused at once.
export const MAX_SWEEP_FRACTION = 0.25;

export function sweepRefusal(
  totalBlobs: number,
  referencedCount: number,
  orphanCount: number,
  unusedPhotoFileCount: number,
): string | null {
  if (totalBlobs > 0 && referencedCount === 0) {
    return "No photo URLs were read from the database.";
  }
  const candidateCount = orphanCount + unusedPhotoFileCount;
  if (candidateCount > totalBlobs * MAX_SWEEP_FRACTION) {
    return `${candidateCount} of ${totalBlobs} blobs look unused, more than the sweep will delete unattended.`;
  }
  return null;
}
