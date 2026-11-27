import type { MediaItem } from "@/lib/media";

// A body link `[caption](photo:N)` points at the Nth attached photo or video
// (1-based, in the post's current order). Nothing in the database ties it to
// the media item, so the numbers are rewritten whenever media is reordered or
// removed (remapPhotoLinks below): the server rewrites the stored body in the
// same statement as the reorder or remove (lib/media-attachments.ts), and the
// editor applies the same remap to its unsaved text.
export const PHOTO_LINK_PATTERN = /^photo:(\d+)$/;

export type PhotoLinkResolution =
  | { kind: "not-photo-link" }
  | { kind: "missing"; description: string }
  | { kind: "found"; index: number };

export function resolvePhotoLink(
  href: string | undefined,
  media: Pick<MediaItem, "id">[],
): PhotoLinkResolution {
  const match = href?.match(PHOTO_LINK_PATTERN);
  if (!match) return { kind: "not-photo-link" };

  const index = Number(match[1]) - 1;
  return index >= 0 && index < media.length
    ? { kind: "found", index }
    : {
        kind: "missing",
        description: `No photo number ${index + 1} (only ${media.length} item${media.length === 1 ? "" : "s"} here)`,
      };
}

// `[caption](photo:N)`, or `![alt](photo:N)`. Group 1 is the optional "!",
// 2 the caption, 3 the number.
const PHOTO_LINK_IN_BODY = /(!?)\[([^\]]*)\]\(photo:(\d+)\)/g;

// Captions of the body links that point at media item number `mediaNumber`
// (1-based). Used to warn before removing a photo that's linked.
export function linkedCaptions(body: string, mediaNumber: number): string[] {
  const captions: string[] = [];
  for (const [, bang, caption, n] of body.matchAll(PHOTO_LINK_IN_BODY)) {
    if (!bang && Number(n) === mediaNumber) captions.push(caption);
  }
  return captions;
}

// Rewrites every photo link in `body` after the media list changed from
// `oldIds` to `newIds` (both in display order), so each link keeps pointing
// at the same item by id. A link whose item is gone from `newIds` becomes
// plain caption text (an image embed is dropped) and its caption is
// returned in `unlinked`. Numbers outside the old list were already broken
// and are left alone. Items only added at the end change nothing.
export function remapPhotoLinks(
  body: string,
  oldIds: string[],
  newIds: string[],
): { body: string; unlinked: string[] } {
  const unlinked: string[] = [];
  const next = body.replace(
    PHOTO_LINK_IN_BODY,
    (whole, bang: string, caption: string, n: string) => {
      const oldIndex = Number(n) - 1;
      if (oldIndex < 0 || oldIndex >= oldIds.length) return whole;

      const newIndex = newIds.indexOf(oldIds[oldIndex]);
      if (newIndex === -1) {
        unlinked.push(caption);
        return bang ? "" : caption;
      }
      return `${bang}[${caption}](photo:${newIndex + 1})`;
    },
  );
  return { body: next, unlinked };
}
