import { isNotNull, and } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import MapView from "./MapViewClient";

// Only published posts with a location — the same isNotNull(publishedAt)
// filter every other reader-facing post list already applies (see
// lib/posts.ts's getTimelinePosts), which is what keeps drafts off the
// map without any separate authorization check
// (008-post-locations/plan.md §5).
export default async function MapPage({
  searchParams,
}: {
  searchParams: Promise<{ post?: string }>;
}) {
  const { post: openPostId } = await searchParams;
  const postsWithLocation = await db
    .select({
      id: posts.id,
      title: posts.title,
      latitude: posts.latitude,
      longitude: posts.longitude,
    })
    .from(posts)
    .where(and(isNotNull(posts.publishedAt), isNotNull(posts.latitude)));

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-8 md:py-12">
      <h1 className="text-2xl font-extrabold mb-1">Map</h1>
      <p className="text-subtle mb-6">A map of all of the places I&apos;ve been so far.</p>
      {postsWithLocation.length === 0 ? (
        <p className="text-subtle">No posts have a location yet.</p>
      ) : (
        <MapView
          posts={postsWithLocation.map((post) => ({
            id: post.id,
            title: post.title,
            // Narrowed by the isNotNull(posts.latitude) filter above —
            // longitude is always set alongside it (lib/location.ts's
            // all-or-nothing invariant), so both are safe to assert
            // non-null here even though Drizzle's inferred type is still
            // nullable.
            latitude: post.latitude as number,
            longitude: post.longitude as number,
          }))}
          openPostId={openPostId}
        />
      )}
    </main>
  );
}
