import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { getTimelineBatch, parseTimelineParams, TIMELINE_BATCH_SIZE } from "@/lib/posts";
import NewPostButton from "@/components/NewPostButton";
import GalleryCard from "@/components/GalleryCard";
import SortSwitch from "@/components/SortSwitch";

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
  const publishedGalleries = firstBatch.items.map((item) => ({
    ...item,
    publishedAt: new Date(item.publishedAt),
    pinnedAt: item.pinnedAt ? new Date(item.pinnedAt) : null,
  }));

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      {isAuthor && <NewPostButton kind="gallery" variant="fab" />}

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-5">
        <h1 className="text-2xl">Galleries</h1>
        <SortSwitch sort={parsedParams.sort} q={parsedParams.q} basePath="/galleries" />
      </div>

      {publishedGalleries.length === 0 && (
        <p className="text-subtle">
          {parsedParams.q ? `No galleries match "${parsedParams.q}".` : "No galleries yet."}
        </p>
      )}

      {publishedGalleries.length > 0 && (
        <ul className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {publishedGalleries.map((gallery) => (
            <li key={gallery.id}>
              <GalleryCard
                gallery={gallery}
                media={gallery.media ?? undefined}
                mediaCount={gallery.mediaCount}
                query={parsedParams.q}
              />
            </li>
          ))}
        </ul>
      )}

    </main>
  );
}
