import Link from "next/link";
import { formatDate } from "@/lib/format-date";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { postMedia, posts } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";
import {
  getPrimaryLocationsByPost,
  getRepresentativeMediaByPost,
} from "@/lib/posts";
import { getCommentCountsByPost } from "@/lib/comments";
import { cn } from "@/lib/cn";
import { buttonClasses } from "@/components/Button";
import PinGalleryButton from "@/components/PinGalleryButton";
import PublishControls from "@/components/PublishControls";
import ScheduledLabel from "@/components/ScheduledLabel";
import NewPostButton from "@/components/NewPostButton";
import DeletePostButton from "@/components/DeletePostButton";
import OverflowMenu from "@/components/OverflowMenu";
import { AdminPostRow, StopRowClick } from "@/components/AdminPostRow";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import { FileIcon, ImageIcon, MailIcon, MapPinIcon } from "@/components/icons";

// What the stat strip can filter the list to.
const FILTERS = ["published", "draft", "images", "videos"] as const;
type Filter = (typeof FILTERS)[number];
const emptyMessage = (f: Filter, plural: string) =>
  ({
    published: `No published ${plural}.`,
    draft: `No draft ${plural}.`,
    images: `No ${plural} with images.`,
    videos: `No ${plural} with videos.`,
  })[f];

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; status?: string }>;
}) {
  await requireAuthor();

  // Two tabs, one query each, backed by a ?kind= param rather than a
  // client-side filter over one big fetch — the admin list is the same
  // table either way (010-galleries/plan.md §7), just scoped to one kind
  // at a time, and defaults to "post" since that's what an author opens
  // this page for most often.
  const params = await searchParams;
  const kind = params.kind === "gallery" ? "gallery" : "post";
  const status = FILTERS.find((f) => f === params.status) ?? null;
  const noun = kind === "gallery" ? "gallery" : "post";
  const pluralNoun = kind === "gallery" ? "galleries" : "posts";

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

  // The tiles below always count the whole tab; the list is what they
  // filter.
  const publishedCount = allPosts.filter((p) => p.publishedAt !== null).length;
  const draftCount = allPosts.length - publishedCount;

  // Distinct photos and videos linked across the whole tab (not just the
  // filtered list, like the other tiles). A photo or video attached to
  // several posts counts once.
  const [{ imageCount, videoCount }] = await db
    .select({
      imageCount: sql<number>`count(distinct ${postMedia.photoId})::int`,
      videoCount: sql<number>`count(distinct ${postMedia.videoId})::int`,
    })
    .from(postMedia)
    .innerJoin(posts, eq(postMedia.postId, posts.id))
    .where(eq(posts.kind, kind));

  // Which posts have at least one photo / video, for the Images and Videos
  // filters.
  const mediaRows = await db
    .selectDistinct({
      postId: postMedia.postId,
      hasPhoto: sql<boolean>`${postMedia.photoId} is not null`,
    })
    .from(postMedia)
    .innerJoin(posts, eq(postMedia.postId, posts.id))
    .where(eq(posts.kind, kind));
  const withPhotos = new Set(mediaRows.filter((r) => r.hasPhoto).map((r) => r.postId));
  const withVideos = new Set(mediaRows.filter((r) => !r.hasPhoto).map((r) => r.postId));

  const visiblePosts = allPosts.filter((p) => {
    switch (status) {
      case "published":
        return p.publishedAt !== null;
      case "draft":
        return p.publishedAt === null;
      case "images":
        return withPhotos.has(p.id);
      case "videos":
        return withVideos.has(p.id);
      default:
        return true;
    }
  });

  const postIds = visiblePosts.map((post) => post.id);
  const [
    { mediaByPost: representativeMediaByPost },
    commentCountByPost,
    primaryLocationByPost,
  ] = await Promise.all([
    getRepresentativeMediaByPost(postIds),
    getCommentCountsByPost(postIds),
    getPrimaryLocationsByPost(postIds),
  ]);

  const statusHref = (next: Filter | null) =>
    `/admin?kind=${kind}${next && status !== next ? `&status=${next}` : ""}`;

  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      {/* The kind switch is the page title; Subscriptions sits
          beside it. */}
      <div className="flex items-center gap-2">
        <div
          role="group"
          aria-label="Content type"
          className="mr-auto flex items-center gap-1 rounded-lg border-2 border-line p-0.5 text-sm font-bold"
        >
          <Link
            href="/admin?kind=post"
            aria-current={kind === "post" ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 transition-colors",
              kind === "post" ? "bg-brand text-white" : "text-subtle hover:text-ink",
            )}
          >
            Posts
          </Link>
          <Link
            href="/admin?kind=gallery"
            aria-current={kind === "gallery" ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 transition-colors",
              kind === "gallery" ? "bg-brand text-white" : "text-subtle hover:text-ink",
            )}
          >
            Galleries
          </Link>
        </div>
        <Link
          href="/admin/subscriptions"
          className={buttonClasses({ variant: "ghost", size: "sm" })}
        >
          <MailIcon className="size-4" />
          Subscriptions
        </Link>
        {/* Floating, like the main posts page. */}
        <NewPostButton kind={kind} variant="fab" />
      </div>

      {/* Tap a stat to filter the list to it; tap it again to clear. */}
      <div className="flex items-stretch overflow-hidden rounded-2xl border-2 border-line bg-white my-4 sm:max-w-lg">
        {(
          [
            { key: "published", label: "Published", count: publishedCount },
            { key: "draft", label: "Drafts", count: draftCount },
            { key: "images", label: "Images", count: imageCount },
            { key: "videos", label: "Videos", count: videoCount },
          ] as const
        ).map(({ key, label, count }) => (
          <Link
            key={key}
            href={statusHref(key)}
            aria-current={status === key ? "true" : undefined}
            className={cn(
              "flex-1 min-w-0 px-3 py-2 border-l-2 border-line first:border-l-0 transition-colors",
              status === key ? "bg-brand-tint shadow-[inset_0_-3px_0_var(--color-brand)]" : "hover:bg-brand-tint",
            )}
          >
            <p className="font-mono text-lg font-extrabold text-brand-dark tabular-nums leading-tight">
              {count}
            </p>
            <p className="text-xs font-bold text-subtle">{label}</p>
          </Link>
        ))}
      </div>

      {visiblePosts.length === 0 && (
        <p className="text-subtle">
          {status ? emptyMessage(status, pluralNoun) : `No ${pluralNoun} yet.`}
        </p>
      )}

      <ul className="flex flex-col bg-white border border-line rounded-2xl overflow-hidden">
        {visiblePosts.map((post) => {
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
                    ? `${post.pinnedAt ? "Pinned · " : ""}Published ${formatDate(post.publishedAt)}`
                    : post.scheduledAt
                      ? <ScheduledLabel scheduledAt={post.scheduledAt} />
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
                <PublishControls
                  kind={kind}
                  postId={post.id}
                  scheduledAt={post.scheduledAt}
                />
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
              <OverflowMenu label={`More actions for ${post.title || "untitled draft"}`}>
                {kind === "gallery" && post.publishedAt && (
                  <PinGalleryButton
                    postId={post.id}
                    pinned={!!post.pinnedAt}
                    className="w-full text-left text-sm font-bold hover:bg-hover rounded-lg px-3 py-2 transition-colors"
                  />
                )}
                <DeletePostButton
                  postId={post.id}
                  kind={kind}
                  label={`Delete ${noun}`}
                  className="w-full text-left text-sm font-bold text-red-600 hover:bg-hover rounded-lg px-3 py-2 transition-colors"
                />
              </OverflowMenu>
            </StopRowClick>
          </AdminPostRow>
          );
        })}
      </ul>
    </main>
  );
}
