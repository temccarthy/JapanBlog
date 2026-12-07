import Link from "next/link";
import { formatDate } from "@/lib/format-date";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import {
  getPrimaryLocationsByPost,
  getRepresentativeMediaByPost,
  getTimelinePosts,
  parseTimelineParams,
} from "@/lib/posts";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import NewPostButton from "@/components/NewPostButton";
import MediaCountBadge from "@/components/MediaCountBadge";
import TimelineControls from "@/components/TimelineControls";
import Pagination from "@/components/Pagination";
import SearchSnippet from "@/components/SearchSnippet";
import { placeholderGradientFor } from "@/lib/placeholderGradient";
import { excerptFromMarkdown } from "@/lib/email-excerpt";
import { MapPinIcon } from "@/components/icons";

// Without a dynamic API (cookies/headers), Next statically prerenders this
// page at build time — baking in whatever posts existed then. The timeline
// has to reflect newly published posts without a redeploy.
export const dynamic = "force-dynamic";

export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; q?: string; page?: string }>;
}) {
  // Independently re-verifies a session here (not just proxy.ts's guard) —
  // this is the page proxy.ts's own gate exists to protect, so it gets the
  // same defense-in-depth every role-dependent entry point has, per
  // lib/require-author.ts's rationale (middleware-bypass CVEs).
  const session = await getSession();
  if (!session.role) {
    redirect("/login");
  }
  const isAuthor = session.role === "author";

  const parsedParams = parseTimelineParams(await searchParams);
  const { posts: publishedPosts, page, totalPages, totalCount } =
    await getTimelinePosts(parsedParams);

  const postIds = publishedPosts.map((post) => post.id);
  const [
    { mediaByPost: representativeMediaByPost, countByPost: mediaCountByPost },
    primaryLocationByPost,
  ] = await Promise.all([
    getRepresentativeMediaByPost(postIds),
    getPrimaryLocationsByPost(postIds),
  ]);

  // Search results are scanned, not admired: no hero, every match is a list
  // card with its snippet in normal text.
  const isSearch = Boolean(parsedParams.q);
  const featured = isSearch ? undefined : publishedPosts[0];
  const rest = isSearch ? publishedPosts : publishedPosts.slice(1);
  const featuredMedia = featured ? representativeMediaByPost.get(featured.id) : undefined;

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      {isAuthor && <NewPostButton variant="fab" />}

      <TimelineControls sort={parsedParams.sort} q={parsedParams.q} />

      {totalCount === 0 && (
        <p className="text-subtle">
          {parsedParams.q ? `No posts match "${parsedParams.q}".` : "No posts yet."}
        </p>
      )}

      {featured && !featuredMedia && (
        // A text-only post: a compact card sized to its text, not a big
        // empty gradient that reads like a photo that failed to load.
        <Link
          href={`/posts/${featured.id}`}
          className="block bg-surface border border-line rounded-2xl p-5 md:p-7 mb-6 transition-colors hover:bg-hover"
        >
          {featured.publishedAt && (
            <p className="text-sm font-semibold text-subtle mb-1">
              {formatDate(featured.publishedAt)}
            </p>
          )}
          {primaryLocationByPost.get(featured.id) && (
            <p className="flex items-center gap-1 text-sm font-semibold text-subtle mb-1 min-w-0">
              <MapPinIcon className="size-3.5 shrink-0" />
              <span className="truncate">
                {primaryLocationByPost.get(featured.id)!.locationLabel}
              </span>
            </p>
          )}
          <h1 className="text-[1.75rem] md:text-4xl font-bold leading-snug text-balance">
            {featured.title}
          </h1>
          {excerptFromMarkdown(featured.body, 160) && (
            <p className="mt-2 text-subtle line-clamp-2">
              {excerptFromMarkdown(featured.body, 160)}
            </p>
          )}
        </Link>
      )}

      {featured && featuredMedia && (
        <Link
          href={`/posts/${featured.id}`}
          className="group relative block h-56 md:h-80 rounded-2xl overflow-hidden mb-6"
        >
          {(() => {
            const media = featuredMedia;
            if (media?.type === "photo") {
              return (
                <PostImage
                  src={media.blobUrl}
                  sizes="(max-width: 768px) 100vw, 1152px"
                  priority
                />
              );
            }
            if (media?.type === "video") {
              return (
                <VideoStill
                  youtubeId={media.youtubeId}
                  seed={featured.id}
                  sizes="(max-width: 768px) 100vw, 1152px"
                  priority
                />
              );
            }
            return (
              <div
                className={`absolute inset-0 bg-gradient-to-br ${placeholderGradientFor(featured.id)}`}
              />
            );
          })()}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent transition-opacity group-hover:opacity-80" />
          <div className="absolute inset-x-0 bottom-0 p-5 md:p-7 text-white">
            {featured.publishedAt && (
              <p className="text-sm font-semibold opacity-90 mb-1">
                {formatDate(featured.publishedAt)}
              </p>
            )}
            {primaryLocationByPost.get(featured.id) && (
              <p className="flex items-center gap-1 text-sm font-semibold opacity-90 mb-1 min-w-0">
                <MapPinIcon className="size-3.5 shrink-0" />
                <span className="truncate">
                  {primaryLocationByPost.get(featured.id)!.locationLabel}
                </span>
              </p>
            )}
            <h1 className="text-[1.75rem] md:text-4xl font-bold leading-snug text-balance drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
              {featured.title}
            </h1>
            {featured.searchSnippet && parsedParams.q && (
              <SearchSnippet
                snippet={featured.searchSnippet}
                query={parsedParams.q}
                className="text-sm text-white/80 line-clamp-2 mt-1"
                matchClassName="text-white"
              />
            )}
          </div>
          <MediaCountBadge count={mediaCountByPost.get(featured.id) ?? 0} />
        </Link>
      )}

      {rest.length > 0 && (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {rest.map((post) => {
            const media = representativeMediaByPost.get(post.id);
            return (
              <li key={post.id}>
                <Link
                  href={`/posts/${post.id}`}
                  className="flex gap-3 items-center bg-surface border border-line rounded-2xl p-2 transition-colors hover:bg-hover"
                >
                  <div className="relative size-[68px] shrink-0 rounded-xl overflow-hidden">
                    {media?.type === "photo" ? (
                      <PostImage src={media.thumbUrl ?? media.blobUrl} sizes="68px" />
                    ) : media?.type === "video" ? (
                      <VideoStill youtubeId={media.youtubeId} seed={post.id} sizes="68px" />
                    ) : (
                      <div
                        className={`absolute inset-0 bg-gradient-to-br ${placeholderGradientFor(post.id)}`}
                      />
                    )}
                    <MediaCountBadge count={mediaCountByPost.get(post.id) ?? 0} size="sm" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-bold text-lg leading-snug line-clamp-2 text-pretty">{post.title}</p>
                    <p className="text-sm text-subtle">
                      {post.publishedAt && formatDate(post.publishedAt)}
                    </p>
                    {primaryLocationByPost.get(post.id) && (
                      <p className="flex items-center gap-1 text-sm text-subtle truncate">
                        <MapPinIcon className="size-3.5 shrink-0" />
                        <span className="truncate">
                          {primaryLocationByPost.get(post.id)!.locationLabel}
                        </span>
                      </p>
                    )}
                    {post.searchSnippet && parsedParams.q && (
                      <SearchSnippet snippet={post.searchSnippet} query={parsedParams.q} />
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Pagination
        page={page}
        totalPages={totalPages}
        sort={parsedParams.sort}
        q={parsedParams.q}
      />
    </main>
  );
}
