import { inArray } from "drizzle-orm";
import { del } from "@vercel/blob";
import { db } from "@/lib/db";
import { photos, postMedia, videos } from "@/lib/db/schema";

// A Photo can be referenced by any number of posts/galleries at once
// (010-galleries/plan.md §1b), so deleting a post_media row doesn't mean
// the underlying Photo should go — only when nothing references it
// anymore. Call this after removing the post_media row(s) for some
// photoIds (by cascade, via a post/gallery delete, or explicitly, via a
// single-photo delete) to clean up any that are now orphaned.
export async function derefPhotos(photoIds: string[]) {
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

  // DB rows first, then blobs — same ordering/reasoning as deletePost and
  // deleteMedia: if a blob delete fails after this, only a hidden blob is
  // orphaned, versus a DB row still pointing at an already-deleted blobUrl.
  await db.delete(photos).where(inArray(photos.id, orphanedIds));

  // An external image's bytes live at its source, not in our Blob store —
  // there's nothing of ours to delete for it (016-external-images/plan.md
  // §2), and its sourceUrl must never reach del().
  const blobUrls = orphanedPhotos.flatMap((photo) =>
    [photo.blobUrl, photo.thumbUrl].filter((url): url is string => url !== null),
  );
  const results = await Promise.allSettled(blobUrls.map((url) => del(url)));
  for (const result of results) {
    if (result.status === "rejected") {
      console.error("Failed to delete blob for orphaned photo:", result.reason);
    }
  }
}

// Same shape as derefPhotos, minus the Blob deletion — a Video owns no
// bytes of its own (012-video-support/plan.md §3), so cleaning up an
// orphaned one is just the `videos` row.
export async function derefVideos(videoIds: string[]) {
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
