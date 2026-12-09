import Link from "next/link";
import { formatDate } from "@/lib/format-date";
import { shortLocationLabel } from "@/lib/format-location";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import SearchSnippet from "@/components/SearchSnippet";
import { MapPinIcon } from "@/components/icons";
import type { MediaItem } from "@/lib/media";

// One post in the month list: a small photo (omitted for a text-only
// post), then the title on one line (so a long title never makes the card
// taller), the date, and the short place on its own full-width line. A
// search result adds the match excerpt. No opening lines and no
// media-count badge: a list card is a pointer, not a preview.
export default function PostCard({
  post,
  media,
  placeLabel,
  query,
}: {
  post: {
    id: string;
    title: string;
    publishedAt: Date | null;
    searchSnippet?: string;
  };
  media: MediaItem | undefined;
  placeLabel: string | undefined;
  query: string | null;
}) {
  const place = placeLabel ? shortLocationLabel(placeLabel) : "";
  const showSnippet = Boolean(post.searchSnippet && query);

  return (
    <Link
      href={`/posts/${post.id}`}
      className="flex h-full gap-3 items-center bg-surface border border-line rounded-2xl p-2.5 transition-colors hover:bg-hover"
    >
      {media && (
        <div className="relative size-[60px] shrink-0 rounded-xl overflow-hidden">
          {media.type === "photo" ? (
            <PostImage src={media.thumbUrl ?? media.blobUrl} sizes="60px" />
          ) : (
            <VideoStill youtubeId={media.youtubeId} seed={post.id} sizes="60px" />
          )}
        </div>
      )}
      <div className="min-w-0 flex-1">
        {/* Whole title on phones (one column, nothing to line up with);
            up to two lines in the two-column grid from lg, as gallery
            cards do, where a row's cards share one height. */}
        <p className="font-display font-semibold text-lg leading-snug text-pretty break-words lg:line-clamp-2">
          {post.title}
        </p>
        {post.publishedAt && (
          <p className="text-sm text-subtle">{formatDate(post.publishedAt)}</p>
        )}
        {place && (
          <p className="flex items-center gap-1 text-sm text-subtle min-w-0">
            <MapPinIcon className="size-3.5 shrink-0" />
            <span className="truncate">{place}</span>
          </p>
        )}
        {showSnippet && (
          <SearchSnippet snippet={post.searchSnippet!} query={query!} />
        )}
      </div>
    </Link>
  );
}
