import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import {
  getPrimaryLocationsByPost,
  getRepresentativePhotosByPost,
  getTimelinePosts,
  parseTimelineParams,
} from "@/lib/posts";
import PostImage from "@/components/PostImage";
import NewPostButton from "@/components/NewPostButton";
import PhotoCountBadge from "@/components/PhotoCountBadge";
import TimelineControls from "@/components/TimelineControls";
import Pagination from "@/components/Pagination";
import SearchSnippet from "@/components/SearchSnippet";
import { placeholderGradientFor } from "@/lib/placeholderGradient";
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
    { photoByPost: representativePhotoByPost, countByPost: photoCountByPost },
    primaryLocationByPost,
  ] = await Promise.all([
    getRepresentativePhotosByPost(postIds),
    getPrimaryLocationsByPost(postIds),
  ]);

  const [featured, ...rest] = publishedPosts;

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      {isAuthor && <NewPostButton variant="fab" />}

      <TimelineControls sort={parsedParams.sort} q={parsedParams.q} />

      {totalCount === 0 && (
        <p className="text-subtle">
          {parsedParams.q ? `No posts match "${parsedParams.q}".` : "No posts yet."}
        </p>
      )}

      {featured && (
        <Link
          href={`/posts/${featured.id}`}
          className="group relative block h-56 md:h-80 rounded-2xl overflow-hidden mb-6"
        >
          {representativePhotoByPost.get(featured.id) ? (
            <PostImage
              src={representativePhotoByPost.get(featured.id)!.blobUrl}
              sizes="(max-width: 768px) 100vw, 1152px"
              priority
            />
          ) : (
            <div
              className={`absolute inset-0 bg-gradient-to-br ${placeholderGradientFor(featured.id)}`}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent transition-opacity group-hover:opacity-80" />
          <div className="absolute inset-x-0 bottom-0 p-5 md:p-7 text-white">
            {featured.publishedAt && (
              <p className="text-sm font-semibold opacity-90 mb-1">
                {featured.publishedAt.toLocaleDateString()}
              </p>
            )}
            {primaryLocationByPost.get(featured.id) && (
              <p className="flex items-center gap-1 text-sm font-semibold opacity-90 mb-1">
                <MapPinIcon className="size-3.5 shrink-0" />
                {primaryLocationByPost.get(featured.id)!.locationLabel}
              </p>
            )}
            <h1 className="text-xl md:text-3xl font-extrabold leading-tight text-balance">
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
          <PhotoCountBadge count={photoCountByPost.get(featured.id) ?? 0} />
        </Link>
      )}

      {rest.length > 0 && (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {rest.map((post) => {
            const photo = representativePhotoByPost.get(post.id);
            return (
              <li key={post.id}>
                <Link
                  href={`/posts/${post.id}`}
                  className="flex gap-3 items-center bg-white border border-line rounded-2xl p-2 transition-colors hover:bg-hover"
                >
                  <div className="relative size-[68px] shrink-0 rounded-xl overflow-hidden">
                    {photo ? (
                      <PostImage src={photo.thumbUrl ?? photo.blobUrl} sizes="68px" />
                    ) : (
                      <div
                        className={`absolute inset-0 bg-gradient-to-br ${placeholderGradientFor(post.id)}`}
                      />
                    )}
                    <PhotoCountBadge count={photoCountByPost.get(post.id) ?? 0} size="sm" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold leading-snug truncate">{post.title}</p>
                    <p className="text-sm text-subtle">
                      {post.publishedAt?.toLocaleDateString()}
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
