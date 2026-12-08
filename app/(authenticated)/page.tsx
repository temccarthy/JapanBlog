import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import {
  getPrimaryLocationsByPost,
  getRepresentativeMediaByPost,
  getTimelinePosts,
  parseTimelineParams,
} from "@/lib/posts";
import { groupByMonth } from "@/lib/timeline";
import NewPostButton from "@/components/NewPostButton";
import Pagination from "@/components/Pagination";
import LeadPost from "@/components/LeadPost";
import PostCard from "@/components/PostCard";
import SortSwitch from "@/components/SortSwitch";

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
  const [{ mediaByPost }, primaryLocationByPost] = await Promise.all([
    getRepresentativeMediaByPost(postIds),
    getPrimaryLocationsByPost(postIds),
  ]);

  // The newest post leads only in the default view: newest first, no
  // search, first page. Search results are scanned, not admired, so they
  // are a flat list; oldest-first and later pages are the month list alone.
  const isSearch = Boolean(parsedParams.q);
  const hasLead = !isSearch && parsedParams.sort === "new" && page === 1;
  const lead = hasLead ? publishedPosts[0] : undefined;
  const rest = lead ? publishedPosts.slice(1) : publishedPosts;
  const groups = isSearch ? [] : groupByMonth(rest);

  const card = (post: (typeof publishedPosts)[number]) => (
    <PostCard
      post={post}
      media={mediaByPost.get(post.id)}
      placeLabel={primaryLocationByPost.get(post.id)?.locationLabel}
      query={parsedParams.q}
    />
  );

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      {isAuthor && <NewPostButton variant="fab" />}

      <h1 className="sr-only">Posts</h1>

      {totalCount === 0 && (
        <p className="text-subtle">
          {parsedParams.q ? `No posts match "${parsedParams.q}".` : "No posts yet."}
        </p>
      )}

      {lead && (
        <LeadPost
          post={lead}
          media={mediaByPost.get(lead.id)}
          placeLabel={primaryLocationByPost.get(lead.id)?.locationLabel}
        />
      )}

      {rest.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-4">
            <h2 className="text-2xl">
              {isSearch ? "Search results" : lead ? "Earlier posts" : "Posts"}
            </h2>
            <SortSwitch sort={parsedParams.sort} q={parsedParams.q} />
          </div>

          {isSearch ? (
            <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {rest.map((post) => (
                <li key={post.id}>{card(post)}</li>
              ))}
            </ul>
          ) : (
            groups.map((group) => (
              <section key={group.key} aria-labelledby={`month-${group.key}`} className="mb-8">
                <h3
                  id={`month-${group.key}`}
                  className="text-lg text-subtle mb-3"
                >
                  {group.label}
                </h3>
                <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {group.items.map((post) => (
                    <li key={post.id}>{card(post)}</li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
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
