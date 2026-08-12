import { requireAuthor } from "@/lib/require-author";
import { getPostOrNotFound, getPostPhotos } from "@/lib/posts";
import { deletePost } from "@/lib/actions/posts";
import DraftCleanupWatcher from "@/components/DraftCleanupWatcher";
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
    <main className="mx-auto max-w-lg w-full px-4 md:px-6 py-8 md:py-12">
      {post.title === "" && <DraftCleanupWatcher postId={post.id} />}
      <h1 className="text-2xl font-extrabold mb-6">
        {post.title === "" ? "New post" : "Edit post"}
      </h1>
      <EditPostForm
        postId={post.id}
        title={post.title}
        body={post.body}
        publishedAt={post.publishedAt}
      />

      <div className="mt-8 pt-6 border-t border-line">
        <h2 className="text-lg font-extrabold mb-4">Photos</h2>
        <PhotoManager key={post.id} postId={post.id} photos={postPhotos} />
      </div>

      <div className="mt-8 pt-6 border-t border-line">
        <form action={deletePost.bind(null, post.id)}>
          <button
            type="submit"
            className="font-bold text-red-600 hover:text-red-700 transition-colors"
          >
            Delete post
          </button>
        </form>
      </div>
    </main>
  );
}
