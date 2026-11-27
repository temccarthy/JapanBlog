"use server";

import { eq, and, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { asNeonDbError } from "@/lib/db-error";
import { photos, postMedia, videos } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";
import { derefPhotos, derefVideos } from "@/lib/actions/media-refs";
import { getPostsWithPhotosForPicker } from "@/lib/posts";
import { parseYouTubeId } from "@/lib/youtube";
import { photoDisplayUrls, type MediaItem } from "@/lib/media";
import {
  describeFetchFailure,
  fetchExternalImage,
  parseExternalImageUrl,
} from "@/lib/external-image";

// Client-callable wrapper — PhotoPicker.tsx (a client component) can't
// import lib/posts.ts's query function directly, only a Server Action.
export async function fetchPostsForPicker(excludeId?: string) {
  await requireAuthor();
  return getPostsWithPhotosForPicker(excludeId);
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
    if (asNeonDbError(error)?.code === "23505") {
      const [existing] = await db
        .select()
        .from(photos)
        .where(eq(photos.contentHash, contentHash));
      if (!existing) throw error;
      const attachment = await attachAtNextPosition(postId, { photoId: existing.id });
      return photoMediaItem(existing, attachment);
    }
    throw error;
  }

  const attachment = await attachAtNextPosition(postId, { photoId: photo.id });

  // No revalidatePath here: revalidating the path a Server Action was
  // called from triggers Next's "update the UI immediately" behavior —
  // an automatic re-reconciliation of the live view that fights
  // MediaManager's own client-owned state (it applies this result
  // directly) and was the actual source of a hydration-mismatch warning.
  return photoMediaItem(photo, attachment);
}

// Attaches a photo already stored (a upload-time dedup hit from
// findPhotoByHash, or pulled in from another post/gallery through the
// photo picker) to this post/gallery without a new blob upload or `photos`
// row (010-galleries/plan.md §2, §6).
// Returns null (rather than throwing) when the photo is gone: the caller's
// lookup and this attach aren't atomic, so a delete that orphaned the photo
// in between is an expected race, not an error. A thrown error here reaches
// the browser as an opaque production "Server Components render" failure
// (React error #441).
// A photo already attached to this post/gallery isn't attached a second
// time (post_media has no (post_id, photo_id) uniqueness, so this is the
// only guard); the existing attachment is returned instead, and
// MediaManager skips an id it already holds.
export async function attachExistingPhoto(
  postId: string,
  photoId: string,
): Promise<MediaItem | null> {
  await requireAuthor();

  const [photo] = await db.select().from(photos).where(eq(photos.id, photoId));
  if (!photo) return null;

  const [existing] = await db
    .select({ id: postMedia.id, position: postMedia.position })
    .from(postMedia)
    .where(and(eq(postMedia.postId, postId), eq(postMedia.photoId, photo.id)));
  const attachment = existing ?? (await attachAtNextPosition(postId, { photoId: photo.id }));
  return photoMediaItem(photo, attachment);
}

// Adds a video by pasting a YouTube URL (spec §4) — parseYouTubeId is
// re-run here, server-side, as the actual authority; the editor's own
// client-side check (MediaManager.tsx) is only for immediate feedback
// before any network round trip. On a 23505 unique violation (the same
// video pasted into a second post/gallery), reuses the existing `videos`
// row instead of failing — the identical race-losing path insertPhoto
// already takes for contentHash (012-video-support/plan.md §4).
export async function attachVideo(postId: string, rawUrl: string): Promise<MediaItem> {
  await requireAuthor();

  const youtubeId = parseYouTubeId(rawUrl);
  if (!youtubeId) {
    throw new Error("That doesn't look like a YouTube video link.");
  }

  let video;
  try {
    [video] = await db.insert(videos).values({ youtubeId }).returning();
  } catch (error) {
    if (asNeonDbError(error)?.code === "23505") {
      const [existing] = await db.select().from(videos).where(eq(videos.youtubeId, youtubeId));
      if (!existing) throw error;
      video = existing;
    } else {
      throw error;
    }
  }

  const attachment = await attachAtNextPosition(postId, { videoId: video.id });

  return {
    type: "video",
    id: attachment.id,
    videoId: video.id,
    youtubeId: video.youtubeId,
    position: attachment.position,
  };
}

// Adds an outside image by pasting its link (016-external-images/plan.md
// §4) — an external image is a Photo whose bytes stay at sourceUrl. The
// fetch here is the actual "is this really an image" authority (the
// editor's own check is only "is it an http(s) URL"); the body is
// discarded, since only the check matters at add time. Same 23505 reuse
// path as insertPhoto/attachVideo for the same link pasted into a second
// post, and the same already-attached guard as attachExistingPhoto.
// A rejected link is returned, not thrown: this check is the author's
// main feedback path, and production Next redacts a thrown Server Action
// error's message down to an opaque generic one.
export async function attachExternalImage(
  postId: string,
  rawUrl: string,
): Promise<{ ok: true; item: MediaItem } | { ok: false; error: string }> {
  await requireAuthor();

  const url = parseExternalImageUrl(rawUrl);
  if (!url) return { ok: false, error: describeFetchFailure("invalid-url") };
  const sourceUrl = url.href;

  const result = await fetchExternalImage(sourceUrl);
  if (!result.ok) return { ok: false, error: describeFetchFailure(result.reason) };

  let photo;
  try {
    [photo] = await db.insert(photos).values({ sourceUrl }).returning();
  } catch (error) {
    if (asNeonDbError(error)?.code === "23505") {
      [photo] = await db.select().from(photos).where(eq(photos.sourceUrl, sourceUrl));
      if (!photo) throw error;
    } else {
      throw error;
    }
  }

  const [existing] = await db
    .select({ id: postMedia.id, position: postMedia.position })
    .from(postMedia)
    .where(and(eq(postMedia.postId, postId), eq(postMedia.photoId, photo.id)));
  const attachment = existing ?? (await attachAtNextPosition(postId, { photoId: photo.id }));
  return { ok: true, item: photoMediaItem(photo, attachment) };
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

// Removes one item from this post/gallery's media list — the underlying
// Photo/Video (and its blob, for a photo) is only actually deleted once
// nothing references it anymore (010-galleries/plan.md §4,
// 012-video-support/plan.md §3), since the same photo/video can be shared
// by other posts/galleries. Reads the row first to know which side it
// pointed at.
export async function deleteMedia(postId: string, mediaId: string) {
  await requireAuthor();

  const [row] = await db
    .select({ photoId: postMedia.photoId, videoId: postMedia.videoId })
    .from(postMedia)
    .where(and(eq(postMedia.id, mediaId), eq(postMedia.postId, postId)));
  if (!row) return;

  await db
    .delete(postMedia)
    .where(and(eq(postMedia.id, mediaId), eq(postMedia.postId, postId)));

  if (row.photoId) {
    await derefPhotos([row.photoId]);
  } else if (row.videoId) {
    await derefVideos([row.videoId]);
  }
}
