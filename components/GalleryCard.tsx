import Link from "next/link";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format-date";
import { placeholderGradientFor } from "@/lib/placeholderGradient";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import PinBadge from "@/components/PinBadge";
import MediaCountBadge from "@/components/MediaCountBadge";
import SearchSnippet from "@/components/SearchSnippet";
import type { MediaItem } from "@/lib/media";

// One gallery tile on the galleries list (moved out of galleries/page.tsx
// so the list can render it from data; specs/018 plan §3).
export default function GalleryCard({
  gallery,
  media,
  mediaCount,
  query,
}: {
  gallery: {
    id: string;
    title: string;
    publishedAt: Date | null;
    pinnedAt: Date | null;
    searchSnippet?: string;
  };
  media: MediaItem | undefined;
  mediaCount: number;
  query: string | null;
}) {
  return (
    <Link href={`/galleries/${gallery.id}`} className="group block">
      <div
        className={cn(
          "relative aspect-square rounded-2xl overflow-hidden mb-2",
          gallery.pinnedAt && "ring-2 ring-brand",
        )}
      >
        {media?.type === "photo" ? (
          <PostImage
            src={media.thumbUrl ?? media.blobUrl}
            sizes="(max-width: 768px) 50vw, 33vw"
          />
        ) : media?.type === "video" ? (
          <VideoStill
            youtubeId={media.youtubeId}
            seed={gallery.id}
            sizes="(max-width: 768px) 50vw, 33vw"
          />
        ) : (
          <div
            className={`absolute inset-0 bg-gradient-to-br ${placeholderGradientFor(gallery.id)}`}
          />
        )}
        {gallery.pinnedAt && <PinBadge />}
        <MediaCountBadge count={mediaCount} />
      </div>
      <p className="font-display font-semibold text-lg leading-snug line-clamp-2 text-pretty group-hover:text-brand-dark transition-colors">
        {gallery.title}
      </p>
      <p className="text-sm text-subtle">
        {gallery.publishedAt && formatDate(gallery.publishedAt)}
      </p>
      {gallery.searchSnippet && query && (
        <SearchSnippet snippet={gallery.searchSnippet} query={query} />
      )}
    </Link>
  );
}
