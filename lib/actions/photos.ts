"use server";

import { and, eq, max } from "drizzle-orm";
import { del } from "@vercel/blob";
import { db } from "@/lib/db";
import { photos } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";

function assertVercelBlobUrl(blobUrl: string) {
  const { hostname } = new URL(blobUrl);
  // Matches the suffix @vercel/blob's own SDK uses internally to validate
  // blob URLs — anything else can't have come from our upload pipeline.
  if (!hostname.endsWith(".blob.vercel-storage.com")) {
    throw new Error("Invalid blob URL.");
  }
}

export async function insertPhoto(postId: string, blobUrl: string) {
  await requireAuthor();
  assertVercelBlobUrl(blobUrl);

  const [{ maxPosition }] = await db
    .select({ maxPosition: max(photos.position) })
    .from(photos)
    .where(eq(photos.postId, postId));

  const [photo] = await db
    .insert(photos)
    .values({
      postId,
      blobUrl,
      position: (maxPosition ?? -1) + 1,
    })
    .returning();

  // No revalidatePath here: revalidating the path a Server Action was
  // called from triggers Next's "update the UI immediately" behavior —
  // an automatic re-reconciliation of the live view that fights
  // PhotoManager's own client-owned state (it applies this result
  // directly) and was the actual source of a hydration-mismatch warning.
  return photo;
}

export async function reorderPhotos(postId: string, orderedPhotoIds: string[]) {
  await requireAuthor();

  await Promise.all(
    orderedPhotoIds.map((photoId, position) =>
      db
        .update(photos)
        .set({ position })
        .where(and(eq(photos.id, photoId), eq(photos.postId, postId))),
    ),
  );
}

export async function deletePhoto(photoId: string) {
  await requireAuthor();

  const [photo] = await db.select().from(photos).where(eq(photos.id, photoId));
  if (!photo) return;

  await del(photo.blobUrl);
  await db.delete(photos).where(eq(photos.id, photoId));
}
