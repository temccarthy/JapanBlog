import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";
import { publishPost, deletePost } from "@/lib/actions/posts";
import EditPostForm from "./EditPostForm";

export default async function EditPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAuthor();
  const { id } = await params;

  const [post] = await db.select().from(posts).where(eq(posts.id, id));
  if (!post) {
    notFound();
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-16">
      <h1 className="text-xl font-semibold mb-6">Edit post</h1>
      <EditPostForm postId={post.id} title={post.title} body={post.body} />

      <div className="mt-8 pt-6 border-t flex items-center gap-4">
        {post.publishedAt ? (
          <span className="text-sm text-gray-600">
            Published {post.publishedAt.toLocaleString()}
          </span>
        ) : (
          <form action={publishPost.bind(null, post.id)}>
            <button
              type="submit"
              className="border rounded px-3 py-2 font-medium"
            >
              Publish
            </button>
          </form>
        )}
        <form action={deletePost.bind(null, post.id)}>
          <button
            type="submit"
            className="border rounded px-3 py-2 font-medium text-red-600"
          >
            Delete post
          </button>
        </form>
      </div>
    </main>
  );
}
