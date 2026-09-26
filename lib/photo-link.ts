import type { MediaItem } from "@/lib/media";

// A body link `[caption](photo:<media id>)` points at one attached photo or
// video by its post_media row id, so reordering or removing other media
// never re-points it. The older `photo:N` form (the Nth item, 1-based) is
// still understood so posts written before this change keep working until
// scripts/migrate-photo-links.ts has rewritten them.
export const PHOTO_LINK_PATTERN = /^photo:(\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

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
  const ref = match[1];

  if (/^\d+$/.test(ref)) {
    const index = Number(ref) - 1;
    return index >= 0 && index < media.length
      ? { kind: "found", index }
      : {
          kind: "missing",
          description: `No photo number ${index + 1} (only ${media.length} item${media.length === 1 ? "" : "s"} here)`,
        };
  }

  const index = media.findIndex((item) => item.id.toLowerCase() === ref.toLowerCase());
  return index >= 0
    ? { kind: "found", index }
    : { kind: "missing", description: "This photo was removed from the post" };
}
