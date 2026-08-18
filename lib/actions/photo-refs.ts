import { inArray } from "drizzle-orm";
import { del } from "@vercel/blob";
import { db } from "@/lib/db";
import { photos, postPhotos } from "@/lib/db/schema";

// A Photo can be referenced by any number of posts/galleries at once
// (010-galleries/plan.md §1b), so deleting a post_photos row doesn't mean
// the underlying Photo should go — only when nothing references it
// anymore. Call this after removing the post_photos row(s) for some
// photoIds (by cascade, via a post/gallery delete, or explicitly, via a
// single-photo delete) to clean up any that are now orphaned.
export async function derefPhotos(photoIds: string[]) {
  if (photoIds.length === 0) return;

  const stillReferenced = await db
    .select({ photoId: postPhotos.photoId })
    .from(postPhotos)
    .where(inArray(postPhotos.photoId, photoIds));
  const referencedIds = new Set(stillReferenced.map((row) => row.photoId));

  const orphanedIds = photoIds.filter((id) => !referencedIds.has(id));
  if (orphanedIds.length === 0) return;

  const orphanedPhotos = await db
    .select({ id: photos.id, blobUrl: photos.blobUrl, thumbUrl: photos.thumbUrl })
    .from(photos)
    .where(inArray(photos.id, orphanedIds));

  // DB rows first, then blobs — same ordering/reasoning as deletePost and
  // deletePhoto: if a blob delete fails after this, only a hidden blob is
  // orphaned, versus a DB row still pointing at an already-deleted blobUrl.
  await db.delete(photos).where(inArray(photos.id, orphanedIds));

  const blobUrls = orphanedPhotos.flatMap((photo) =>
    photo.thumbUrl ? [photo.blobUrl, photo.thumbUrl] : [photo.blobUrl],
  );
  const results = await Promise.allSettled(blobUrls.map((url) => del(url)));
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("Failed to delete blob for orphaned photo:", result.reason);
    }
  }
}
