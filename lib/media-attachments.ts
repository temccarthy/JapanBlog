import { and, asc, eq, sql } from "drizzle-orm";
import { db, rawSql } from "@/lib/db";
import { asNeonDbError } from "@/lib/db-error";
import { photos, postMedia, posts } from "@/lib/db/schema";
import { parseYouTubeId } from "@/lib/youtube";
import {
  photoDisplayUrls,
  reconcileMediaOrder,
  type MediaItem,
  type MediaOrderChange,
} from "@/lib/media";
import {
  release,
  storeOutsideImage,
  storeUpload,
  storeVideo,
  tryDeleteFiles,
  type StoredPhoto,
} from "@/lib/stored-media";
import { remapPhotoLinks } from "@/lib/photo-link";
import {
  describeFetchFailure,
  fetchExternalImage,
  parseExternalImageUrl,
} from "@/lib/external-image";

// Every way of adding media to, or removing it from, a post/gallery lives
// here (017-architecture-deepening/plan.md Part A): the "already attached to
// this post" guard, the next position, the order, and letting go of media a
// removal leaves unused. Callers never see any of it. The photo and video
// rows themselves, and their files, belong to lib/stored-media.ts.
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

type Ref = { photoId: string } | { videoId: string };

// The only way a post_media row is inserted, so every source gets the guard
// by construction. post_media has no (post_id, photo_id) or (post_id,
// video_id) uniqueness, so this check is the only thing stopping the same
// photo/video attaching to a post twice; the existing attachment is
// returned instead, and lib/media-session.ts skips an id it already holds.
async function attachOnce(
  postId: string,
  ref: Ref,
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

// The photo or video was deleted between storing (or finding) it and
// attaching it. Told apart from the post being gone, which is the same error
// code on a different constraint.
const MEDIA_GONE_CONSTRAINTS = [
  "post_media_photo_id_photos_id_fk",
  "post_media_video_id_videos_id_fk",
];

function isMediaGone(error: unknown): boolean {
  const dbError = asNeonDbError(error);
  return (
    dbError?.code === "23503" && MEDIA_GONE_CONSTRAINTS.includes(dbError.constraint ?? "")
  );
}

// attachOnce for media that may have no other user: if it fails, for example
// because the post was deleted during the upload, the row is let go again so
// nothing unused is left behind. release checks for other uses, so a shared
// photo is safe.
async function attachOrRelease(postId: string, ref: Ref) {
  try {
    return await attachOnce(postId, ref);
  } catch (error) {
    if (!isMediaGone(error)) {
      await release([{ photoId: null, videoId: null, ...ref }]).catch((releaseError) =>
        console.error("Failed to clean up after a failed attach:", releaseError),
      );
    }
    throw error;
  }
}

// Stores, then attaches. If the stored row was an existing one that got
// deleted in between, storing again makes a new one, once. `canStoreAgain`
// is asked about the row that went.
async function storeAndAttach<T extends { id: string }>(
  postId: string,
  store: () => Promise<T>,
  toRef: (row: T) => Ref,
  canStoreAgain: (row: T) => boolean = () => true,
): Promise<{ row: T; attachment: { id: string; position: number } }> {
  const first = await store();
  try {
    return { row: first, attachment: await attachOrRelease(postId, toRef(first)) };
  } catch (error) {
    if (!isMediaGone(error) || !canStoreAgain(first)) throw error;
  }
  const second = await store();
  return { row: second, attachment: await attachOrRelease(postId, toRef(second)) };
}

// Builds the photo MediaItem for an attachment from a `photos` row — via
// photoDisplayUrls, the one place its nullable storage columns turn into a
// browser URL (016-external-images/plan.md §2).
function photoMediaItem(
  photo: StoredPhoto,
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
// automatic re-reconciliation of the live view that fights the media session's
// own client-owned state (it applies these results directly) and was the
// actual source of a hydration-mismatch warning.
export async function attach(postId: string, source: AttachSource): Promise<AttachResult> {
  switch (source.kind) {
    case "upload": {
      assertVercelBlobUrl(source.blobUrl);
      assertVercelBlobUrl(source.thumbUrl);
      const { blobUrl, thumbUrl } = source;
      const { row: photo, attachment } = await storeAndAttach(
        postId,
        () => storeUpload(source),
        (row) => ({ photoId: row.id }),
        // If the row that went was this upload's own, its files went with
        // it, so a new row would point at nothing. Failing instead lets the
        // editor's Retry upload them again.
        (row) => row.blobUrl !== blobUrl,
      );
      // Lost the race to a byte-identical upload (the same file picked
      // twice in one selection, or in two tabs at once — both missed
      // findPhotoByHash before either saved). The existing row wins and
      // these just-uploaded copies would otherwise sit in Blob unreferenced.
      // Nothing else knows these URLs, so deleting them can't break a page.
      // Only once attached: until then, storing again may still need them.
      if (photo.blobUrl !== blobUrl) await tryDeleteFiles([blobUrl, thumbUrl]);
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
      try {
        const attachment = await attachOrRelease(postId, { photoId: photo.id });
        return { ok: true, item: photoMediaItem(photo, attachment) };
      } catch (error) {
        if (isMediaGone(error)) return { ok: false, reason: "gone" };
        throw error;
      }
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
      const { row: video, attachment } = await storeAndAttach(
        postId,
        () => storeVideo(youtubeId),
        (row) => ({ videoId: row.id }),
      );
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

      const { row: photo, attachment } = await storeAndAttach(
        postId,
        () => storeOutsideImage(sourceUrl),
        (row) => ({ photoId: row.id }),
      );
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
