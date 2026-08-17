import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";
import { publishPost } from "@/lib/actions/posts";
import { getRepresentativePhotosByPost } from "@/lib/posts";
import { getCommentCountsByPost } from "@/lib/comments";
import { cn } from "@/lib/cn";
import Button, { buttonClasses } from "@/components/Button";
import NewPostButton from "@/components/NewPostButton";
import DeletePostButton from "@/components/DeletePostButton";
import { AdminPostRow, StopRowClick } from "@/components/AdminPostRow";
import PostImage from "@/components/PostImage";
import { FileIcon, ImageIcon, MailIcon } from "@/components/icons";

export default async function AdminPage() {
  await requireAuthor();

  const allPosts = await db
    .select()
    .from(posts)
    // Drafts first (publishedAt IS NULL sorts true-before-false under
    // DESC), newest-first within each group — an author mid-edit on a
    // handful of drafts shouldn't have to scroll past a long published
    // history to find them.
    .orderBy(desc(sql`${posts.publishedAt} is null`), desc(posts.createdAt));

  const { photoByPost: representativePhotoByPost } =
    await getRepresentativePhotosByPost(allPosts.map((post) => post.id));
  const commentCountByPost = await getCommentCountsByPost(
    allPosts.map((post) => post.id),
  );

  const publishedCount = allPosts.filter((p) => p.publishedAt !== null).length;
  const draftCount = allPosts.length - publishedCount;

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
        <h1 className="text-2xl font-extrabold">Posts</h1>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/subscriptions"
            className={buttonClasses({ variant: "ghost" })}
          >
            <MailIcon className="size-4" />
            Subscriptions
          </Link>
          <NewPostButton />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-6 sm:max-w-xs">
        <div className="bg-brand-tint rounded-2xl p-3.5">
          <p className="font-mono text-2xl font-extrabold text-brand-dark tabular-nums">
            {publishedCount}
          </p>
          <p className="text-xs font-bold text-subtle mt-0.5">Published</p>
        </div>
        <div className="bg-brand-tint rounded-2xl p-3.5">
          <p className="font-mono text-2xl font-extrabold text-brand-dark tabular-nums">
            {draftCount}
          </p>
          <p className="text-xs font-bold text-subtle mt-0.5">Drafts</p>
        </div>
      </div>

      {allPosts.length === 0 && (
        <p className="text-subtle">No posts yet.</p>
      )}

      <ul className="flex flex-col bg-white border border-line rounded-2xl overflow-hidden">
        {allPosts.map((post) => {
          const photo = representativePhotoByPost.get(post.id);
          return (
          <AdminPostRow
            key={post.id}
            href={`/admin/posts/${post.id}/edit`}
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 px-4 py-3.5 border-b border-line last:border-b-0 transition-colors hover:bg-hover"
          >
            <Link
              href={`/admin/posts/${post.id}/edit`}
              className="flex items-center gap-3 min-w-0"
            >
              {photo ? (
                <div className="relative size-9 rounded-lg overflow-hidden shrink-0">
                  <PostImage src={photo.thumbUrl ?? photo.blobUrl} sizes="36px" />
                </div>
              ) : (
                <div
                  className={cn(
                    "size-9 rounded-lg flex items-center justify-center shrink-0",
                    post.publishedAt ? "bg-mint/30 text-mint-ink" : "bg-coral/20 text-[#c65c3a]",
                  )}
                >
                  {post.publishedAt ? (
                    <ImageIcon className="size-[17px]" />
                  ) : (
                    <FileIcon className="size-[17px]" />
                  )}
                </div>
              )}
              <div className="min-w-0">
                <p
                  className={cn("font-bold truncate", post.title === "" && "italic text-subtle")}
                >
                  {post.title === "" ? "Untitled draft" : post.title}
                </p>
                <p className="text-sm text-subtle">
                  {post.publishedAt
                    ? `Published ${post.publishedAt.toLocaleString()}`
                    : "Draft"}
                </p>
                {!!commentCountByPost.get(post.id) && (
                  <p className="text-sm text-subtle">
                    {commentCountByPost.get(post.id)}{" "}
                    {commentCountByPost.get(post.id) === 1 ? "comment" : "comments"}
                  </p>
                )}
              </div>
            </Link>
            <StopRowClick className="flex items-center justify-end gap-2 shrink-0">
              {/* A blank title can't sensibly be published — nothing to
                  show as the headline — so the row's own edit link is the
                  only way in until a title exists. publishPost also
                  refuses server-side (WHERE title != ''), so this is a
                  display-layer convenience, not the actual guard. */}
              {!post.publishedAt && post.title !== "" && (
                <form action={publishPost.bind(null, post.id)}>
                  <Button type="submit" size="sm">
                    Publish
                  </Button>
                </form>
              )}
              {/* Gated on a title existing for the same reason Publish is
                  above — an empty draft has nothing to preview, and
                  posts/[id]/page.tsx's own author-preview path still
                  renders it, just with a blank headline. */}
              {post.title !== "" && (
                <Link
                  href={`/posts/${post.id}`}
                  className={buttonClasses({ variant: "ghost", size: "sm" })}
                >
                  View post
                </Link>
              )}
              <DeletePostButton
                postId={post.id}
                label="Delete"
                className="text-sm font-bold text-red-600 hover:text-red-700 transition-colors px-2"
              />
            </StopRowClick>
          </AdminPostRow>
          );
        })}
      </ul>
    </main>
  );
}
