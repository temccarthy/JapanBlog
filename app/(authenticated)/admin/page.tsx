import Link from "next/link";
import { desc } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";
import { publishPost, deletePost } from "@/lib/actions/posts";

export default async function AdminPage() {
  await requireAuthor();

  const allPosts = await db
    .select()
    .from(posts)
    .orderBy(desc(posts.createdAt));

  return (
    <main className="mx-auto max-w-2xl px-4 py-16">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-semibold">Posts</h1>
        <Link
          href="/admin/new"
          className="border rounded px-3 py-2 font-medium"
        >
          New post
        </Link>
      </div>

      {allPosts.length === 0 && (
        <p className="text-gray-600">No posts yet.</p>
      )}

      <ul className="flex flex-col gap-3">
        {allPosts.map((post) => (
          <li
            key={post.id}
            className="border rounded px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4"
          >
            <div className="min-w-0">
              <Link
                href={`/admin/posts/${post.id}/edit`}
                className="font-medium underline block truncate"
              >
                {post.title}
              </Link>
              <p className="text-sm text-gray-600">
                {post.publishedAt
                  ? `Published ${post.publishedAt.toLocaleString()}`
                  : "Draft"}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!post.publishedAt && (
                <form action={publishPost.bind(null, post.id)}>
                  <button type="submit" className="border rounded px-2 py-1 text-sm">
                    Publish
                  </button>
                </form>
              )}
              <form action={deletePost.bind(null, post.id)}>
                <button
                  type="submit"
                  className="border rounded px-2 py-1 text-sm text-red-600"
                >
                  Delete
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
