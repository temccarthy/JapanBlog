import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";
import { publishPost } from "@/lib/actions/posts";
import { publishGallery } from "@/lib/actions/galleries";
import {
  getPrimaryLocationsByPost,
  getRepresentativeMediaByPost,
  getTotalPhotoCount,
} from "@/lib/posts";
import { getCommentCountsByPost } from "@/lib/comments";
import { cn } from "@/lib/cn";
import Button, { buttonClasses } from "@/components/Button";
import NewPostButton from "@/components/NewPostButton";
import DeletePostButton from "@/components/DeletePostButton";
import { AdminPostRow, StopRowClick } from "@/components/AdminPostRow";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import { FileIcon, ImageIcon, MailIcon, MapPinIcon } from "@/components/icons";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string }>;
}) {
  await requireAuthor();

  // Two tabs, one query each, backed by a ?kind= param rather than a
  // client-side filter over one big fetch — the admin list is the same
  // table either way (010-galleries/plan.md §7), just scoped to one kind
  // at a time, and defaults to "post" since that's what an author opens
  // this page for most often.
  const kind = (await searchParams).kind === "gallery" ? "gallery" : "post";
  const noun = kind === "gallery" ? "gallery" : "post";
  const pluralNoun = kind === "gallery" ? "galleries" : "posts";
  const publishAction = kind === "gallery" ? publishGallery : publishPost;

  const allPosts = await db
    .select()
    .from(posts)
    .where(eq(posts.kind, kind))
    // Drafts first (publishedAt IS NULL sorts true-before-false under
    // DESC), newest-first within each group — an author mid-edit on a
    // handful of drafts shouldn't have to scroll past a long published
    // history to find them. Published posts sort by publishedAt (not
    // createdAt) to match the public timeline's own order (lib/posts.ts) —
    // a post drafted long ago but published today should show up where it
    // actually landed on the site, not buried under its draft-era date.
    .orderBy(
      desc(sql`${posts.publishedAt} is null`),
      desc(posts.publishedAt),
      desc(posts.createdAt),
    );

  const postIds = allPosts.map((post) => post.id);
  const [
    { mediaByPost: representativeMediaByPost },
    commentCountByPost,
    totalPhotoCount,
    primaryLocationByPost,
  ] = await Promise.all([
    getRepresentativeMediaByPost(postIds),
    getCommentCountsByPost(postIds),
    // Site-wide, not scoped to the post/gallery tab below — a photo
    // isn't "a post's photo" or "a gallery's photo" any more than the
    // other way around.
    getTotalPhotoCount(),
    getPrimaryLocationsByPost(postIds),
  ]);

  const publishedCount = allPosts.filter((p) => p.publishedAt !== null).length;
  const draftCount = allPosts.length - publishedCount;

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
        <h1 className="text-2xl font-extrabold">
          {kind === "gallery" ? "Galleries" : "Posts"}
        </h1>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/subscriptions"
            className={buttonClasses({ variant: "ghost" })}
          >
            <MailIcon className="size-4" />
            Subscriptions
          </Link>
          <NewPostButton kind={kind} />
        </div>
      </div>

      <div className="flex items-center gap-1 mb-5 rounded-lg border-2 border-line p-0.5 text-sm font-bold self-start w-fit">
        <Link
          href="/admin?kind=post"
          className={cn(
            "rounded-md px-3 py-1.5 transition-colors",
            kind === "post" ? "bg-brand text-white" : "text-subtle hover:text-ink",
          )}
        >
          Posts
        </Link>
        <Link
          href="/admin?kind=gallery"
          className={cn(
            "rounded-md px-3 py-1.5 transition-colors",
            kind === "gallery" ? "bg-brand text-white" : "text-subtle hover:text-ink",
          )}
        >
          Galleries
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-3 mb-6 sm:max-w-sm">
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
        <div className="bg-brand-tint rounded-2xl p-3.5">
          <p className="font-mono text-2xl font-extrabold text-brand-dark tabular-nums">
            {totalPhotoCount}
          </p>
          <p className="text-xs font-bold text-subtle mt-0.5">Photos</p>
        </div>
      </div>

      {allPosts.length === 0 && (
        <p className="text-subtle">No {pluralNoun} yet.</p>
      )}

      <ul className="flex flex-col bg-white border border-line rounded-2xl overflow-hidden">
        {allPosts.map((post) => {
          const media = representativeMediaByPost.get(post.id);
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
              {media?.type === "photo" ? (
                <div className="relative size-9 rounded-lg overflow-hidden shrink-0">
                  <PostImage src={media.thumbUrl ?? media.blobUrl} sizes="36px" />
                </div>
              ) : media?.type === "video" ? (
                <div className="relative size-9 rounded-lg overflow-hidden shrink-0">
                  <VideoStill youtubeId={media.youtubeId} seed={post.id} sizes="36px" />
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
                {/* A gallery never has a location (008-post-locations/
                    plan.md §1 — locations are a post-only concept), so
                    this only ever renders on the post tab. */}
                {primaryLocationByPost.get(post.id) && (
                  <p className="text-sm text-subtle flex items-center gap-1 min-w-0">
                    <MapPinIcon className="size-3.5 shrink-0" />
                    <span className="truncate">
                      {primaryLocationByPost.get(post.id)!.locationLabel}
                    </span>
                  </p>
                )}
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
                <form action={publishAction.bind(null, post.id)}>
                  <Button type="submit" size="sm">
                    Publish
                  </Button>
                </form>
              )}
              {/* Gated on a title existing for the same reason Publish is
                  above — an empty draft has nothing to preview or edit
                  beyond what the row's own click-to-edit already offers.
                  Unpublished: "Edit" (there's nothing published to view
                  yet, and this is the one explicit way in besides
                  clicking the row itself). Published: "View", to the
                  actual public page. Same word count either way ("Edit
                  {noun}"/"View {noun}") so the button never changes width
                  between rows. */}
              {post.title !== "" && (
                <Link
                  href={
                    post.publishedAt
                      ? kind === "gallery"
                        ? `/galleries/${post.id}`
                        : `/posts/${post.id}`
                      : `/admin/posts/${post.id}/edit`
                  }
                  className={buttonClasses({ variant: "ghost", size: "sm" })}
                >
                  {post.publishedAt ? "View" : "Edit"} {noun}
                </Link>
              )}
              <DeletePostButton
                postId={post.id}
                kind={kind}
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
