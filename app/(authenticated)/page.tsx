import Link from "next/link";
import Image from "next/image";
import { asc, desc, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { photos, posts } from "@/lib/db/schema";

// Without a dynamic API (cookies/headers), Next statically prerenders this
// page at build time — baking in whatever posts existed then. The timeline
// has to reflect newly published posts without a redeploy.
export const dynamic = "force-dynamic";

export default async function TimelinePage() {
  const publishedPosts = await db
    .select()
    .from(posts)
    .where(isNotNull(posts.publishedAt))
    .orderBy(desc(posts.publishedAt));

  const postIds = publishedPosts.map((post) => post.id);

  // One query for every post's photos, ordered by position — the first
  // occurrence per postId encountered below is the lowest-position one,
  // avoiding an N+1 query per post for the timeline's representative photo.
  const allPhotos = postIds.length
    ? await db
        .select()
        .from(photos)
        .where(inArray(photos.postId, postIds))
        .orderBy(asc(photos.position))
    : [];

  const representativePhotoByPost = new Map<string, (typeof allPhotos)[number]>();
  for (const photo of allPhotos) {
    if (!representativePhotoByPost.has(photo.postId)) {
      representativePhotoByPost.set(photo.postId, photo);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <h1 className="text-xl font-semibold mb-6">Japan Trip Blog</h1>

      {publishedPosts.length === 0 && (
        <p className="text-gray-600">No posts yet.</p>
      )}

      <ul className="flex flex-col gap-6">
        {publishedPosts.map((post) => {
          const photo = representativePhotoByPost.get(post.id);
          return (
            <li key={post.id}>
              <Link
                href={`/posts/${post.id}`}
                className="flex gap-4 items-center"
              >
                {photo && (
                  <div className="relative w-24 h-24 shrink-0 rounded overflow-hidden border">
                    {/* unoptimized: see PhotoManager.tsx for why — photos
                        are already downscaled/compressed client-side, and
                        the Image Optimizer's SSRF guard can false-positive
                        depending on a reader's network path. */}
                    <Image
                      src={photo.blobUrl}
                      alt=""
                      fill
                      sizes="96px"
                      className="object-cover"
                      unoptimized
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-medium underline">{post.title}</p>
                  <p className="text-sm text-gray-600">
                    {post.publishedAt?.toLocaleDateString()}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
