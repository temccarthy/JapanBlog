import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getTimelineBatch, parseTimelineParams, TIMELINE_BATCH_SIZE } from "@/lib/posts";
import NewPostButton from "@/components/NewPostButton";
import SortSwitch from "@/components/SortSwitch";
import TimelineList from "@/components/TimelineList";

// Same reasoning as the home timeline (app/(authenticated)/page.tsx):
// without a dynamic API this page would statically prerender at build
// time, baking in whatever galleries existed then.
export const dynamic = "force-dynamic";

export default async function GalleriesPage({
  searchParams,
}: {
  searchParams: Promise<{ sort?: string; q?: string }>;
}) {
  // Independently re-verifies a session here (not just proxy.ts's guard),
  // same defense-in-depth every role-dependent entry point has.
  const session = await getSession();
  if (!session.role) {
    redirect("/login");
  }
  const isAuthor = session.role === "author";

  const parsedParams = parseTimelineParams(await searchParams);
  const firstBatch = await getTimelineBatch({
    kind: "gallery",
    sort: parsedParams.sort,
    q: parsedParams.q,
    offset: 0,
    limit: TIMELINE_BATCH_SIZE,
  });

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      {isAuthor && <NewPostButton kind="gallery" variant="fab" />}

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-5">
        <h1 className="text-2xl">Galleries</h1>
        <SortSwitch sort={parsedParams.sort} q={parsedParams.q} basePath="/galleries" />
      </div>

      {firstBatch.items.length === 0 && (
        <p className="text-subtle">
          {parsedParams.q ? `No galleries match "${parsedParams.q}".` : "No galleries yet."}
        </p>
      )}

      {firstBatch.items.length > 0 && (
        <TimelineList
          // A new sort or search is a new list, not more of this one.
          key={`${parsedParams.sort}|${parsedParams.q ?? ""}`}
          kind="gallery"
          sort={parsedParams.sort}
          q={parsedParams.q}
          layout="gallery-grid"
          initialItems={firstBatch.items}
          initialHasMore={firstBatch.hasMore}
          endCaption="That's every gallery."
        />
      )}
    </main>
  );
}
