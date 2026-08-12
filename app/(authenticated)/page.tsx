import Link from "next/link";
import { asc, desc, inArray, isNotNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { photos, posts } from "@/lib/db/schema";
import { getSession } from "@/lib/session";
import PostImage from "@/components/PostImage";

// Without a dynamic API (cookies/headers), Next statically prerenders this
// page at build time — baking in whatever posts existed then. The timeline
// has to reflect newly published posts without a redeploy.
export const dynamic = "force-dynamic";

// Stands in for a real cover photo when a post has none yet — a few fixed
// gradients so the feed doesn't look uniform while photos get added.
const placeholderGradients = [
  "from-[#cfe4fb] to-[#6fa8dc]",
  "from-[#c7f0e4] to-[#8fd9c4]",
  "from-[#ffe9ae] to-[#ffd873]",
  "from-[#ffd2c2] to-[#ff9f80]",
];

function placeholderFor(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash + id.charCodeAt(i)) % placeholderGradients.length;
  return placeholderGradients[hash];
}

export default async function TimelinePage() {
  // Independently re-verifies a session here (not just proxy.ts's guard) —
  // this is the page proxy.ts's own gate exists to protect, so it gets the
  // same defense-in-depth every role-dependent entry point has, per
  // lib/require-author.ts's rationale (middleware-bypass CVEs).
  const session = await getSession();
  if (!session.role) {
    redirect("/login");
  }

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

  const [featured, ...rest] = publishedPosts;

  return (
    <main className="mx-auto max-w-4xl w-full px-4 md:px-6 py-6 md:py-10">
      {publishedPosts.length === 0 && (
        <p className="text-subtle">No posts yet.</p>
      )}

      {featured && (
        <Link
          href={`/posts/${featured.id}`}
          className="relative block h-56 md:h-80 rounded-2xl overflow-hidden mb-6"
        >
          {representativePhotoByPost.get(featured.id) ? (
            <PostImage
              src={representativePhotoByPost.get(featured.id)!.blobUrl}
              sizes="(max-width: 768px) 100vw, 896px"
            />
          ) : (
            <div
              className={`absolute inset-0 bg-gradient-to-br ${placeholderFor(featured.id)}`}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 md:p-7 text-white">
            {featured.publishedAt && (
              <p className="text-sm font-semibold opacity-90 mb-1">
                {featured.publishedAt.toLocaleDateString()}
              </p>
            )}
            <h1 className="text-xl md:text-3xl font-extrabold leading-tight text-balance">
              {featured.title}
            </h1>
          </div>
        </Link>
      )}

      {rest.length > 0 && (
        <ul className="flex flex-col gap-3">
          {rest.map((post) => {
            const photo = representativePhotoByPost.get(post.id);
            return (
              <li key={post.id}>
                <Link
                  href={`/posts/${post.id}`}
                  className="flex gap-3 items-center bg-white border border-line rounded-2xl p-2"
                >
                  <div className="relative size-[68px] shrink-0 rounded-xl overflow-hidden">
                    {photo ? (
                      <PostImage src={photo.blobUrl} sizes="68px" />
                    ) : (
                      <div
                        className={`absolute inset-0 bg-gradient-to-br ${placeholderFor(post.id)}`}
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold leading-snug truncate">{post.title}</p>
                    <p className="text-sm text-subtle">
                      {post.publishedAt?.toLocaleDateString()}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
