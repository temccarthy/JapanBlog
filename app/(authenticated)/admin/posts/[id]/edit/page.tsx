import Link from "next/link";
import { requireAuthor } from "@/lib/require-author";
import { getPostOrNotFound, getPostPhotos, getSavedLocations } from "@/lib/posts";
import { buttonClasses } from "@/components/Button";
import DraftCleanupWatcher from "@/components/DraftCleanupWatcher";
import DeletePostButton from "@/components/DeletePostButton";
import { ChevronLeftIcon } from "@/components/icons";
import EditPostClient from "./EditPostClient";

export default async function EditPostPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAuthor();
  const { id } = await params;

  // Neither getPostPhotos nor getSavedLocations depends on the post row,
  // only on `id` from params — safe to run alongside the post lookup
  // instead of after it.
  const [post, postPhotos, savedLocations] = await Promise.all([
    getPostOrNotFound(id),
    getPostPhotos(id),
    getSavedLocations(id),
  ]);

  const kind = post.kind as "post" | "gallery";
  const noun = kind === "gallery" ? "gallery" : "post";

  return (
    <main className="page-fade-in mx-auto max-w-lg md:max-w-3xl w-full px-4 md:px-6 py-8 md:py-12">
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
            href={kind === "gallery" ? `/galleries/${post.id}` : `/posts/${post.id}`}
            className={buttonClasses({ variant: "ghost", size: "sm" })}
          >
            View {noun}
          </Link>
        )}
      </div>
      <EditPostClient
        postId={post.id}
        kind={kind}
        title={post.title}
        body={post.body}
        publishedAt={post.publishedAt}
        skipNotification={post.skipNotification}
        photos={postPhotos}
        latitude={post.latitude}
        longitude={post.longitude}
        locationLabel={post.locationLabel}
        savedLocations={savedLocations}
      />

      <div className="mt-8 pt-6 border-t border-line">
        <DeletePostButton postId={post.id} kind={kind} />
      </div>
    </main>
  );
}
