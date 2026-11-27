// Pure media-list types — no DB, so both Server Components and the email
// senders can import them (012-video-support/plan.md §2).

// `id` is the post_media row's id (the attachment), not the photo's or
// video's own id — the honest key for reorder/delete/drag-and-drop, since
// unlike a photo's id it's unique even when the same photo/video is
// attached to more than one post.
//
// An external image (016-external-images/plan.md §2) is a "photo" like any
// other — every reader-facing render site draws it the same way. For one,
// `blobUrl` is this site's own gated proxy path (so it still means "the URL
// a browser on this site loads"), `external` is true, and `sourceUrl` is
// the pasted link — used only where the proxy can't be (email) and for the
// editor's "outside image" badge.
export type MediaItem =
  | {
      type: "photo";
      id: string;
      photoId: string;
      blobUrl: string;
      thumbUrl: string | null;
      external: boolean;
      sourceUrl: string | null;
      position: number;
    }
  | {
      type: "video";
      id: string;
      videoId: string;
      youtubeId: string;
      position: number;
    };

export type PhotoDisplay = {
  blobUrl: string;
  thumbUrl: string | null;
  external: boolean;
  sourceUrl: string | null;
};

export function externalImageProxyPath(photoId: string): string {
  return `/api/external-image/${photoId}`;
}

// The one place a `photos` row's nullable storage columns turn into what a
// browser loads. Returns null for a row breaking the exactly-one-of rule
// (the DB's CHECKs make that impossible, but callers drop it loudly rather
// than render nothing silently).
export function photoDisplayUrls(row: {
  id: string;
  blobUrl: string | null;
  thumbUrl: string | null;
  sourceUrl: string | null;
}): PhotoDisplay | null {
  if (row.sourceUrl && !row.blobUrl) {
    return {
      blobUrl: externalImageProxyPath(row.id),
      thumbUrl: null,
      external: true,
      sourceUrl: row.sourceUrl,
    };
  }
  if (row.blobUrl && !row.sourceUrl) {
    return { blobUrl: row.blobUrl, thumbUrl: row.thumbUrl, external: false, sourceUrl: null };
  }
  return null;
}

// What an email (which can't pass the password gate) should load for a
// photo: the outside link itself for an external image — the same
// deliberate exception youtubeStillUrl makes for video stills.
export function emailPhotoUrl(item: Extract<MediaItem, { type: "photo" }>): string {
  return item.sourceUrl ?? item.thumbUrl ?? item.blobUrl;
}
