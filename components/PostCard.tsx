import Link from "next/link";
import { formatDate } from "@/lib/format-date";
import { shortLocationLabel } from "@/lib/format-location";
import { excerptFromMarkdown } from "@/lib/email-excerpt";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import SearchSnippet from "@/components/SearchSnippet";
import { MapPinIcon } from "@/components/icons";
import type { MediaItem } from "@/lib/media";

// One post in the month list (specs/018 spec §5): a small photo (omitted
// for a text-only post), date and short place, the title (two lines at
// most), and one line of the opening, or the match excerpt when searching.
// No media-count badge: a list card is a pointer, not a gallery.
export default function PostCard({
  post,
  media,
  placeLabel,
  query,
}: {
  post: {
    id: string;
    title: string;
    body: string;
    publishedAt: Date | null;
    searchSnippet?: string;
  };
  media: MediaItem | undefined;
  placeLabel: string | undefined;
  query: string | null;
}) {
  const place = placeLabel ? shortLocationLabel(placeLabel) : "";
  const showSnippet = Boolean(post.searchSnippet && query);
  const excerpt = showSnippet ? "" : excerptFromMarkdown(post.body, 140);

  return (
    <Link
      href={`/posts/${post.id}`}
      className="flex gap-3 items-start bg-surface border border-line rounded-2xl p-2.5 transition-colors hover:bg-hover"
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
        <p className="flex items-center gap-1 text-sm text-subtle min-w-0">
          {post.publishedAt && (
            <span className="shrink-0">{formatDate(post.publishedAt)}</span>
          )}
          {place && (
            <>
              <MapPinIcon className="size-3.5 shrink-0 ml-1" />
              <span className="truncate">{place}</span>
            </>
          )}
        </p>
        <p className="font-display font-semibold text-lg leading-snug line-clamp-2 text-pretty">
          {post.title}
        </p>
        {showSnippet ? (
          <SearchSnippet snippet={post.searchSnippet!} query={query!} />
        ) : (
          excerpt && <p className="text-sm text-subtle truncate">{excerpt}</p>
        )}
      </div>
    </Link>
  );
}
