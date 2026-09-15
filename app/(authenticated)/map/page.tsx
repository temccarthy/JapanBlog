import { isNotNull, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { postLocations, posts } from "@/lib/db/schema";
import MapView from "./MapViewClient";

// One row per location, not per post (011-multiple-post-locations/
// plan.md §5) — a post with three locations contributes three pins. The
// isNotNull(posts.publishedAt) filter, applied via the join, is the same
// one every other reader-facing post list already uses (see
// lib/posts.ts's getTimelinePosts) — it's what keeps drafts' locations
// off the map without any separate authorization check
// (008-post-locations/plan.md §5).
export default async function MapPage({
  searchParams,
}: {
  searchParams: Promise<{ post?: string; loc?: string }>;
}) {
  const { post: openPostId, loc } = await searchParams;
  const openLocationPosition = loc ? Number(loc) : 0;
  const locations = await db
    .select({
      postId: posts.id,
      postTitle: posts.title,
      latitude: postLocations.latitude,
      longitude: postLocations.longitude,
      locationLabel: postLocations.locationLabel,
      position: postLocations.position,
    })
    .from(postLocations)
    .innerJoin(posts, eq(postLocations.postId, posts.id))
    .where(isNotNull(posts.publishedAt));

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-8 md:py-12">
      <h1 className="text-2xl font-extrabold mb-1">Map</h1>
      <p className="text-subtle mb-6">A map of all of the places I&apos;ve been so far.</p>
      {locations.length === 0 ? (
        <p className="text-subtle">No posts have a location yet.</p>
      ) : (
        <MapView
          posts={locations}
          openPostId={openPostId}
          openLocationPosition={Number.isFinite(openLocationPosition) ? openLocationPosition : 0}
        />
      )}
    </main>
  );
}
