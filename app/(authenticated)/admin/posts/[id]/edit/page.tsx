import { requireAuthor } from "@/lib/require-author";
import { getPostOrNotFound, getPostPhotos } from "@/lib/posts";
import { deletePost } from "@/lib/actions/posts";
import EditPostForm from "./EditPostForm";
import PhotoManager from "./PhotoManager";

export default async function EditPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAuthor();
  const { id } = await params;

  // getPostPhotos doesn't depend on the post row, only on `id` from
  // params — safe to run alongside the post lookup instead of after it.
  const [post, postPhotos] = await Promise.all([
    getPostOrNotFound(id),
    getPostPhotos(id),
  ]);

  return (
    <main className="mx-auto max-w-lg px-4 py-16">
      <h1 className="text-xl font-semibold mb-6">Edit post</h1>
      <EditPostForm
        postId={post.id}
        title={post.title}
        body={post.body}
        publishedAt={post.publishedAt}
      />

      <div className="mt-8 pt-6 border-t">
        <h2 className="text-lg font-semibold mb-4">Photos</h2>
        <PhotoManager key={post.id} postId={post.id} photos={postPhotos} />
      </div>

      <div className="mt-8 pt-6 border-t">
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
