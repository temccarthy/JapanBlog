// Pure media-list types — no DB, so both Server Components and the email
// senders can import them (012-video-support/plan.md §2).

// `id` is the post_media row's id (the attachment), not the photo's or
// video's own id — the honest key for reorder/delete/drag-and-drop, since
// unlike a photo's id it's unique even when the same photo/video is
// attached to more than one post.
export type MediaItem =
  | {
      type: "photo";
      id: string;
      photoId: string;
      blobUrl: string;
      thumbUrl: string | null;
      position: number;
    }
  | {
      type: "video";
      id: string;
      videoId: string;
      youtubeId: string;
      position: number;
    };
