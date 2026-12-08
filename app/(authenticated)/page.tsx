import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getTimelineBatch, parseTimelineParams, TIMELINE_BATCH_SIZE } from "@/lib/posts";
import NewPostButton from "@/components/NewPostButton";
import LeadPost from "@/components/LeadPost";
import SortSwitch from "@/components/SortSwitch";
import TimelineList from "@/components/TimelineList";

// Without a dynamic API (cookies/headers), Next statically prerenders this
// page at build time — baking in whatever posts existed then. The timeline
// has to reflect newly published posts without a redeploy.
export const dynamic = "force-dynamic";

export default async function TimelinePage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; q?: string }>;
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
  const firstBatch = await getTimelineBatch({
    kind: "post",
    sort: parsedParams.sort,
    q: parsedParams.q,
    offset: 0,
    limit: TIMELINE_BATCH_SIZE,
  });
  const firstItems = firstBatch.items;

  // The newest post leads only in the default view: newest first, no
  // search. Search results are scanned, not admired, so they are a flat
  // list; oldest-first is the month list alone. The lead is item 0 of the
  // first batch, rendered here above the list.
  const isSearch = Boolean(parsedParams.q);
  const hasLead = !isSearch && parsedParams.sort === "new";
  const lead = hasLead ? firstItems[0] : undefined;
  const restCount = lead ? firstItems.length - 1 : firstItems.length;

  const endCaption = isSearch
    ? "That's every match."
    : parsedParams.sort === "new"
      ? "That's the first post."
      : "You're all caught up.";

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      {isAuthor && <NewPostButton variant="fab" />}

      <h1 className="sr-only">Posts</h1>

      {firstItems.length === 0 && (
        <p className="text-subtle">
          {parsedParams.q ? `No posts match "${parsedParams.q}".` : "No posts yet."}
        </p>
      )}

      {lead && (
        <LeadPost
          post={{
            ...lead,
            body: firstBatch.firstBody ?? "",
            publishedAt: new Date(lead.publishedAt),
          }}
          media={lead.media ?? undefined}
          placeLabel={lead.placeLabel ?? undefined}
        />
      )}

      {restCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-4">
          <h2 className="text-2xl">Posts</h2>
          <SortSwitch sort={parsedParams.sort} q={parsedParams.q} />
        </div>
      )}

      {firstItems.length > 0 && (
        <TimelineList
          // A new sort or search is a new list, not more of this one.
          key={`${parsedParams.sort}|${parsedParams.q ?? ""}`}
          kind="post"
          sort={parsedParams.sort}
          q={parsedParams.q}
          layout={isSearch ? "flat" : "months"}
          initialItems={firstItems}
          initialHasMore={firstBatch.hasMore}
          skipFirst={Boolean(lead)}
          endCaption={endCaption}
        />
      )}
    </main>
  );
}
