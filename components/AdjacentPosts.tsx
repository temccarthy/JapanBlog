import Link from "next/link";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import { placeholderGradientFor } from "@/lib/placeholderGradient";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import type { AdjacentPost } from "@/lib/posts";

function Card({
  post,
  direction,
}: {
  post: AdjacentPost;
  direction: "older" | "newer";
}) {
  const { media } = post;
  return (
    <Link
      href={`/posts/${post.id}`}
      className="flex items-center gap-3 bg-surface border border-line rounded-2xl p-2 transition-colors hover:bg-hover min-w-0"
    >
      <div className="relative size-[56px] shrink-0 rounded-xl overflow-hidden">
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
        <p className="flex items-center gap-1 text-xs font-bold text-subtle uppercase tracking-wide">
          {direction === "older" && <ChevronLeftIcon className="size-3.5" />}
          {direction === "older" ? "Older" : "Newer"}
          {direction === "newer" && <ChevronRightIcon className="size-3.5" />}
        </p>
        <p className="font-display font-bold text-lg leading-snug line-clamp-2 text-pretty">{post.title}</p>
      </div>
    </Link>
  );
}

// "Older / Newer" at the end of a post, so someone catching up on several
// posts in a row doesn't have to go back to the timeline between each one.
export default function AdjacentPosts({
  older,
  newer,
}: {
  older: AdjacentPost | null;
  newer: AdjacentPost | null;
}) {
  if (!older && !newer) return null;
  return (
    <nav aria-label="More posts" className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-3">
      {older ? <Card post={older} direction="older" /> : <div />}
      {newer ? <Card post={newer} direction="newer" /> : <div />}
    </nav>
  );
}
