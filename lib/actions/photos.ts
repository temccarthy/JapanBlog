"use server";

import { and, eq, sql } from "drizzle-orm";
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

export async function insertPhoto(postId: string, blobUrl: string, thumbUrl: string) {
  await requireAuthor();
  assertVercelBlobUrl(blobUrl);
  assertVercelBlobUrl(thumbUrl);

  // Computed in the same statement as the insert (rather than a separate
  // SELECT MAX(position) beforehand) so two near-simultaneous uploads to
  // the same post can't both read the same max and land on the same
  // position — each INSERT sees the effect of any row already committed.
  const [photo] = await db
    .insert(photos)
    .values({
      postId,
      blobUrl,
      thumbUrl,
      position: sql<number>`(
        SELECT COALESCE(MAX(${photos.position}), -1) + 1
        FROM ${photos}
        WHERE ${photos.postId} = ${postId}
      )`,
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

  // DB row first, then blob(s) — same ordering as deletePost, and for the
  // same reason: if the blob delete fails after this, only a hidden blob
  // is orphaned, versus a DB row still pointing at an already-deleted
  // blobUrl (a visibly broken image) if the order were reversed.
  await db.delete(photos).where(eq(photos.id, photoId));
  await del(photo.thumbUrl ? [photo.blobUrl, photo.thumbUrl] : photo.blobUrl);
}
