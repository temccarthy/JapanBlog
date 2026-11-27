import Link from "next/link";
import { requireAuthor } from "@/lib/require-author";
import {
  getPostLocations,
  getPostMedia,
  getPostOrNotFound,
  getSavedLocations,
} from "@/lib/posts";
import { buttonClasses } from "@/components/Button";
import DraftCleanupWatcher from "@/components/DraftCleanupWatcher";
import DeletePostButton from "@/components/DeletePostButton";
import { ChevronLeftIcon } from "@/components/icons";
import { publicPath, toContentKind } from "@/lib/content-kind";
import EditPostSync from "./EditPostSync";

export default async function EditPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAuthor();
  const { id } = await params;

  // None of getPostMedia/getSavedLocations/getPostLocations depends on
  // the post row, only on `id` from params — safe to run alongside the
  // post lookup instead of after it.
  const [post, postMedia, savedLocations, locations] = await Promise.all([
    getPostOrNotFound(id),
    getPostMedia(id),
    getSavedLocations(id),
    getPostLocations(id),
  ]);

  const kind = toContentKind(post.kind);
  const noun = kind === "gallery" ? "gallery" : "post";

  return (
    <main className="page-fade-in mx-auto max-w-lg md:max-w-3xl w-full px-4 md:px-6 pt-8 md:pt-12 pb-12">
      {post.title === "" && <DraftCleanupWatcher postId={post.id} />}
      <Link
        href="/admin"
        className="inline-flex items-center gap-1 text-sm font-bold text-subtle hover:text-brand-dark mb-4"
      >
        <ChevronLeftIcon className="size-4" />
        Back to admin
      </Link>
      <div className="flex items-center justify-between gap-4 mb-6">
        <h1 className="text-2xl font-extrabold">
          {post.title === "" ? `New ${noun}` : `Edit ${noun}`}
        </h1>
        {post.title !== "" && (
          <Link
            href={publicPath(kind, post.id)}
            className={buttonClasses({ variant: "ghost", size: "sm" })}
          >
            View {noun}
          </Link>
        )}
      </div>
      <EditPostSync
        postId={post.id}
        kind={kind}
        title={post.title}
        body={post.body}
        publishedAt={post.publishedAt}
        scheduledAt={post.scheduledAt}
        skipNotification={post.skipNotification}
        media={postMedia}
        locations={locations}
        savedLocations={savedLocations}
        revision={post.revision}
      />

      <div className="mt-8 pt-6 border-t border-line">
        <DeletePostButton postId={post.id} kind={kind} />
      </div>
    </main>
  );
}
