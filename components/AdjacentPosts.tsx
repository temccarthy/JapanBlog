import Link from "next/link";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import { placeholderGradientFor } from "@/lib/placeholderGradient";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import type { AdjacentPost } from "@/lib/posts";
import { cn } from "@/lib/cn";

function Card({
  post,
  direction,
}: {
  post: AdjacentPost;
  direction: "older" | "newer";
}) {
  const { media } = post;
  const newer = direction === "newer";
  return (
    <Link
      href={`/posts/${post.id}`}
      className={cn(
        "flex items-center gap-3 bg-surface border border-line rounded-2xl p-3 sm:p-2 transition-colors hover:bg-hover min-w-0",
        // Below sm both cards share one row, too narrow for a thumbnail, so
        // Newer reads from the right edge, like a pager.
        newer && "text-right sm:text-left",
      )}
    >
      <div className="hidden sm:block relative size-[56px] shrink-0 rounded-xl overflow-hidden">
        {media?.type === "photo" ? (
          <PostImage src={media.thumbUrl ?? media.blobUrl} sizes="56px" />
        ) : media?.type === "video" ? (
          <VideoStill youtubeId={media.youtubeId} seed={post.id} sizes="56px" />
        ) : (
          <div
            className={`absolute inset-0 bg-gradient-to-br ${placeholderGradientFor(post.id)}`}
          />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            "flex items-center gap-1 text-xs font-bold text-subtle uppercase tracking-wide",
            newer && "justify-end sm:justify-start",
          )}
        >
          {!newer && <ChevronLeftIcon className="size-3.5" />}
          {newer ? "Newer" : "Older"}
          {newer && <ChevronRightIcon className="size-3.5" />}
        </p>
        <p className="font-display font-bold text-base sm:text-lg leading-snug line-clamp-3 sm:line-clamp-2 text-pretty">
          {post.title}
        </p>
      </div>
    </Link>
  );
}

// "Older / Newer" at the end of a post, so someone catching up on several
// posts in a row doesn't have to go back to the timeline between each one.
// Always one row: Older on the left, Newer on the right.
export default function AdjacentPosts({
  older,
  newer,
}: {
  older: AdjacentPost | null;
  newer: AdjacentPost | null;
}) {
  if (!older && !newer) return null;
  return (
    <nav aria-label="More posts" className="mt-10 grid grid-cols-2 gap-3">
      {older ? <Card post={older} direction="older" /> : <div />}
      {newer ? <Card post={newer} direction="newer" /> : <div />}
    </nav>
  );
}
