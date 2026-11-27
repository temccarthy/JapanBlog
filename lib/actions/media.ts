"use server";

import { eq, and } from "drizzle-orm";
import { db } from "@/lib/db";
import { photos, postMedia } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";
import { attach, detach } from "@/lib/media-attachments";
import { getPostsWithPhotosForPicker } from "@/lib/posts";
import type { MediaItem } from "@/lib/media";

// The attach/detach rules (get-or-create, already-attached guard, position,
// orphan cleanup) live in lib/media-attachments.ts. Each action here is
// requireAuthor() plus one call, mapped to the shape its caller expects.

// Client-callable wrapper — PhotoPicker.tsx (a client component) can't
// import lib/posts.ts's query function directly, only a Server Action.
export async function fetchPostsForPicker(excludeId?: string) {
  await requireAuthor();
  return getPostsWithPhotosForPicker(excludeId);
}

// Looked up client-side before uploading a freshly-selected file, keyed on
// a hash of its original (pre-re-encode) bytes — a hit means this exact
// file is already stored somewhere and MediaManager can skip straight to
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
): Promise<MediaItem> {
  await requireAuthor();
  const result = await attach(postId, { kind: "upload", blobUrl, thumbUrl, contentHash });
  // An upload can't come back "gone" or "rejected"; throw rather than guess.
  if (!result.ok) throw new Error("Couldn't attach the uploaded photo.");
  return result.item;
}

// Attaches a photo already stored (an upload-time dedup hit from
// findPhotoByHash, or pulled in from another post/gallery through the
// photo picker) to this post/gallery without a new blob upload or `photos`
// row (010-galleries/plan.md §2, §6). Returns null (rather than throwing)
// when the photo is gone.
export async function attachExistingPhoto(
  postId: string,
  photoId: string,
): Promise<MediaItem | null> {
  await requireAuthor();
  const result = await attach(postId, { kind: "photo", photoId });
  return result.ok ? result.item : null;
}

// Adds a video by pasting a YouTube URL (spec §4). Throws on a bad link:
// MediaManager's own client-side check already filtered obvious misses, so
// this only fires on a tampered or stale request.
export async function attachVideo(postId: string, rawUrl: string): Promise<MediaItem> {
  await requireAuthor();
  const result = await attach(postId, { kind: "youtube", url: rawUrl });
  if (!result.ok) {
    throw new Error(result.reason === "rejected" ? result.error : "Couldn't add that video.");
  }
  return result.item;
}

// Adds an outside image by pasting its link (016-external-images/plan.md
// §4). A rejected link is returned, not thrown: this check is the author's
// main feedback path, and production Next redacts a thrown Server Action
// error's message down to an opaque generic one.
export async function attachExternalImage(
  postId: string,
  rawUrl: string,
): Promise<{ ok: true; item: MediaItem } | { ok: false; error: string }> {
  await requireAuthor();
  const result = await attach(postId, { kind: "external", url: rawUrl });
  if (result.ok) return { ok: true, item: result.item };
  return {
    ok: false,
    error: result.reason === "rejected" ? result.error : "Couldn't add that image.",
  };
}

// Keyed on the post_media row id (the attachment), not the photo's/video's
// own id — the same photo or video can be attached to a post more than
// once isn't possible today, but the attachment id is the honest key
// regardless (012-video-support/plan.md §2).
export async function reorderMedia(postId: string, orderedMediaIds: string[]) {
  await requireAuthor();

  await Promise.all(
    orderedMediaIds.map((mediaId, position) =>
      db
        .update(postMedia)
        .set({ position })
        .where(and(eq(postMedia.id, mediaId), eq(postMedia.postId, postId))),
    ),
  );
}

export async function deleteMedia(postId: string, mediaId: string) {
  await requireAuthor();
  await detach(postId, mediaId);
}
