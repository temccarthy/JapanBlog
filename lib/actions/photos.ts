"use server";

import { eq, and, sql } from "drizzle-orm";
import { NeonDbError } from "@neondatabase/serverless";
import { db } from "@/lib/db";
import { photos, postPhotos } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";
import { derefPhotos } from "@/lib/actions/photo-refs";
import { getPostsWithPhotosForPicker } from "@/lib/posts";

// Client-callable wrapper — PhotoPicker.tsx (a client component) can't
// import lib/posts.ts's query function directly, only a Server Action.
export async function fetchPostsForPicker() {
  await requireAuthor();
  return getPostsWithPhotosForPicker();
}

function assertVercelBlobUrl(blobUrl: string) {
  const { hostname } = new URL(blobUrl);
  // Matches the suffix @vercel/blob's own SDK uses internally to validate
  // blob URLs — anything else can't have come from our upload pipeline.
  if (!hostname.endsWith(".blob.vercel-storage.com")) {
    throw new Error("Invalid blob URL.");
  }
}

// Computed in the same statement as the insert (rather than a separate
// SELECT MAX(position) beforehand) so two near-simultaneous attaches to the
// same post/gallery can't both read the same max and land on the same
// position — each INSERT sees the effect of any row already committed.
async function attachAtNextPosition(postId: string, photoId: string): Promise<number> {
  const [row] = await db
    .insert(postPhotos)
    .values({
      postId,
      photoId,
      position: sql<number>`(
        SELECT COALESCE(MAX(${postPhotos.position}), -1) + 1
        FROM ${postPhotos}
        WHERE ${postPhotos.postId} = ${postId}
      )`,
    })
    .returning({ position: postPhotos.position });
  return row.position;
}

// Looked up client-side before uploading a freshly-selected file, keyed on
// a hash of its original (pre-re-encode) bytes — a hit means this exact
// file is already stored somewhere and PhotoManager can skip straight to
// attachExistingPhoto instead of encoding/uploading a duplicate
// (010-galleries/plan.md §2).
export async function findPhotoByHash(hash: string) {
  await requireAuthor();
  const [photo] = await db.select().from(photos).where(eq(photos.contentHash, hash));
  return photo ?? null;
}

export async function insertPhoto(
  postId: string,
  blobUrl: string,
  thumbUrl: string,
  contentHash: string,
) {
  await requireAuthor();
  assertVercelBlobUrl(blobUrl);
  assertVercelBlobUrl(thumbUrl);

  let photo;
  try {
    [photo] = await db.insert(photos).values({ blobUrl, thumbUrl, contentHash }).returning();
  } catch (error) {
    // Two near-simultaneous uploads of the exact same new file can both
    // pass findPhotoByHash's check before either has inserted —
    // content_hash's UNIQUE constraint is what actually closes that race.
    // Losing it isn't a real error: another upload of the same file just
    // won, so attach to that photo instead of failing this one.
    if (error instanceof NeonDbError && error.code === "23505") {
      const [existing] = await db
        .select()
        .from(photos)
        .where(eq(photos.contentHash, contentHash));
      if (!existing) throw error;
      const position = await attachAtNextPosition(postId, existing.id);
      return { ...existing, position };
    }
    throw error;
  }

  const position = await attachAtNextPosition(postId, photo.id);

  // No revalidatePath here: revalidating the path a Server Action was
  // called from triggers Next's "update the UI immediately" behavior —
  // an automatic re-reconciliation of the live view that fights
  // PhotoManager's own client-owned state (it applies this result
  // directly) and was the actual source of a hydration-mismatch warning.
  return { ...photo, position };
}

// Attaches a photo already stored (a upload-time dedup hit from
// findPhotoByHash, or pulled in from another post/gallery through the
// photo picker) to this post/gallery without a new blob upload or `photos`
// row (010-galleries/plan.md §2, §6).
export async function attachExistingPhoto(postId: string, photoId: string) {
  await requireAuthor();

  const [photo] = await db.select().from(photos).where(eq(photos.id, photoId));
  if (!photo) throw new Error("Photo not found.");

  const position = await attachAtNextPosition(postId, photo.id);
  return { ...photo, position };
}

export async function reorderPhotos(postId: string, orderedPhotoIds: string[]) {
  await requireAuthor();

  await Promise.all(
    orderedPhotoIds.map((photoId, position) =>
      db
        .update(postPhotos)
        .set({ position })
        .where(and(eq(postPhotos.photoId, photoId), eq(postPhotos.postId, postId))),
    ),
  );
}

// Removes a photo from this post/gallery only — the underlying photo (and
// its blob) is only actually deleted once nothing references it anymore
// (010-galleries/plan.md §4), since the same photo can be shared by other
// posts/galleries.
export async function deletePhoto(postId: string, photoId: string) {
  await requireAuthor();

  await db
    .delete(postPhotos)
    .where(and(eq(postPhotos.postId, postId), eq(postPhotos.photoId, photoId)));
  await derefPhotos([photoId]);
}
