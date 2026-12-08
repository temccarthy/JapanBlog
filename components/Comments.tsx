"use client";

import { formatDateTimeJapan, formatRelative } from "@/lib/format-date";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteComment, markCommentUnread } from "@/lib/actions/comments";
import { groupComments, type Comment } from "@/lib/group-comments";
import CommentForm from "@/components/CommentForm";
import { smoothScrollToCommentHash } from "@/lib/smooth-scroll";
import UnreadCommentTracker from "@/components/UnreadCommentTracker";
import { MinusIcon, PlusIcon, TorriIcon } from "@/components/icons";

function CommentRow({
  comment,
  postId,
  isAuthor,
  onReply,
  replyCount,
  isCollapsed,
  onToggleCollapsed,
  onMarkedUnread,
}: {
  comment: Comment;
  postId: string;
  isAuthor: boolean;
  onReply?: () => void;
  replyCount?: number;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
  onMarkedUnread?: () => void;
}) {
  const isDeleted = comment.deletedAt !== null;
  const canMarkUnread =
    isAuthor && !isDeleted && !comment.byAuthor && comment.readAt !== null;
  // A "[deleted]" comment only stuck around because it had replies at the
  // time it was deleted (see deleteComment in lib/actions/comments.ts) — if
  // those replies are since gone too, there's nothing left to preserve it
  // for, so it's still eligible for the same delete action (which hard-
  // deletes once replyCount is 0).
  const canDelete = isAuthor && (!isDeleted || (replyCount ?? 0) === 0);
  const router = useRouter();
  const [, startTransition] = useTransition();

  return (
    <div
      id={`comment-${comment.id}`}
      // Offsets the anchor scroll target so the sticky top header (h-14ish,
      // see SiteNav.tsx) doesn't cover the top of the comment when the bell
      // dropdown (or any #comment-{id} link) scrolls it into view.
      className="scroll-mt-20"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 mb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={isCollapsed ? "Expand reply" : "Collapse reply"}
            aria-expanded={!isCollapsed}
            className="shrink-0 size-7 flex items-center justify-center rounded-lg border border-line text-subtle hover:text-body hover:border-subtle transition-colors"
          >
            {isCollapsed ? (
              <PlusIcon className="size-4" />
            ) : (
              <MinusIcon className="size-4" />
            )}
          </button>
          <p className="font-bold truncate">
            {isDeleted ? "[deleted]" : comment.authorName}
          </p>
          {!isDeleted && comment.byAuthor && (
            <span
              role="img"
              aria-label="Tim (author)"
              className="shrink-0 flex"
            >
              <TorriIcon className="size-4 text-torii" />
            </span>
          )}
          {isCollapsed && !!replyCount && (
            <span className="text-sm text-subtle shrink-0">
              ({replyCount} {replyCount === 1 ? "reply" : "replies"})
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <time
            className="text-sm text-subtle"
            dateTime={comment.createdAt.toISOString()}
            title={formatDateTimeJapan(comment.createdAt)}
            suppressHydrationWarning
          >
            {formatRelative(comment.createdAt)}
          </time>
          {canMarkUnread && (
            <button
              type="button"
              onClick={() => {
                onMarkedUnread?.();
                startTransition(async () => {
                  await markCommentUnread(comment.id);
                  // Same reasoning as UnreadCommentTracker's post-action
                  // refresh — the bell lives in a shared layout, not this
                  // page, so revalidatePath alone doesn't update it here.
                  router.refresh();
                });
              }}
              className="text-xs font-bold text-subtle hover:text-brand-dark transition-colors"
            >
              Mark unread
            </button>
          )}
          {canDelete && (
            <form
              action={deleteComment.bind(null, comment.id, postId)}
              onSubmit={(e) => {
                if (
                  !window.confirm("Delete this comment? This can't be undone.")
                ) {
                  e.preventDefault();
                }
              }}
            >
              <button
                type="submit"
                className="text-xs font-bold text-danger hover:text-danger-dark transition-colors"
              >
                Delete
              </button>
            </form>
          )}
        </div>
      </div>
      {!isCollapsed && (
        <>
          <p className="text-body whitespace-pre-wrap">
            {isDeleted ? "[deleted]" : comment.body}
          </p>
          {!isDeleted && onReply && (
            <button
              type="button"
              onClick={onReply}
              className="-ml-1 px-1 min-h-9 inline-flex items-center text-sm font-bold text-brand hover:text-brand-dark transition-colors"
            >
              Reply
            </button>
          )}
        </>
      )}
    </div>
  );
}

export default function Comments({
  postId,
  comments,
  isAuthor,
  isPublished,
}: {
  postId: string;
  comments: Comment[];
  isAuthor: boolean;
  isPublished: boolean;
}) {
  const [replyingToId, setReplyingToId] = useState<string | null>(null);

  // Scroll to a #comment-{id} target once the comments have actually
  // rendered. The browser/Next can't be relied on for this: on a client
  // navigation (e.g. the bell dropdown) Next looks for the hash target while
  // posts/[id]/loading.tsx's skeleton is still on screen, finds nothing and
  // stays at the top; on a hard load the native jump races the streamed
  // content. Keyed on postId so navigating between posts re-runs it. Same-
  // page bell links are handled in NotificationBell (this doesn't re-run).
  useEffect(() => {
    smoothScrollToCommentHash(window.location.hash);
  }, [postId]);

  // Collapsed state is purely local/ephemeral — resets on reload, which is
  // fine (and simpler than persisting it) since it's a reading aid, not
  // data. Collapsing a comment hides its body and, for a top-level
  // comment, its replies too — a reply has no children of its own to hide.
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  // Ids explicitly marked unread by the author during this page visit.
  // Without this, clicking "Mark unread" on a comment still on screen would
  // get immediately re-observed and re-marked read by
  // UnreadCommentTracker's IntersectionObserver the moment the page
  // revalidates with readAt cleared — a comment can't be "still visible" AND
  // "not yet seen" at once, but this button means the author has seen it
  // and wants it flagged anyway, so it's excluded from auto-read tracking
  // until they leave and come back.
  const [suppressedFromAutoRead, setSuppressedFromAutoRead] = useState<
    Set<string>
  >(new Set());
  const grouped = groupComments(comments);
  const totalCount = comments.length;
  // Memoized so UnreadCommentTracker's effect (keyed on this array's
  // identity) doesn't tear down and rebuild its IntersectionObserver on
  // every unrelated Comments re-render (collapsing a comment, opening a
  // reply form) — only when the comments themselves or the suppressed set
  // actually change.
  const unreadIds = useMemo(
    () =>
      comments
        .filter(
          (c) =>
            c.readAt === null &&
            !c.byAuthor &&
            !suppressedFromAutoRead.has(c.id),
        )
        .map((c) => c.id),
    [comments, suppressedFromAutoRead],
  );

  function suppressFromAutoRead(id: string) {
    setSuppressedFromAutoRead((prev) => new Set(prev).add(id));
  }

  function toggleCollapsed(id: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section className="mt-10">
      {isAuthor && <UnreadCommentTracker unreadIds={unreadIds} />}
      <h2 className="text-xl font-bold mb-4">
        {totalCount === 0 ? "Replies" : `Replies (${totalCount})`}
      </h2>

      {totalCount === 0 && (
        <p className="text-sm text-subtle mb-4">No comments yet.</p>
      )}

      <ul className="flex flex-col gap-6 mb-8">
        {grouped.map((comment) => {
          const isCollapsed = collapsedIds.has(comment.id);
          return (
            <li key={comment.id}>
              <CommentRow
                comment={comment}
                postId={postId}
                isAuthor={isAuthor}
                replyCount={comment.replies.length}
                isCollapsed={isCollapsed}
                onToggleCollapsed={() => toggleCollapsed(comment.id)}
                onReply={
                  isPublished ? () => setReplyingToId(comment.id) : undefined
                }
                onMarkedUnread={() => suppressFromAutoRead(comment.id)}
              />
              {/* One thin thread line down the left of the form and the replies
                  together: a rail on an unrounded container, not a stripe on a
                  card. */}
              {!isCollapsed &&
                (replyingToId === comment.id || comment.replies.length > 0) && (
                  <div className="mt-3 ml-3 pl-4 border-l-2 border-line flex flex-col gap-5">
                    {replyingToId === comment.id && (
                      <CommentForm
                        postId={postId}
                        parentId={comment.id}
                        replyingToName={
                          comment.deletedAt ? undefined : comment.authorName
                        }
                        autoFocus
                        onPosted={() => setReplyingToId(null)}
                        onCancel={() => setReplyingToId(null)}
                        isAuthor={isAuthor}
                      />
                    )}
                    {comment.replies.length > 0 && (
                      <ul className="flex flex-col gap-5">
                        {comment.replies.map((reply) => {
                          const isReplyCollapsed = collapsedIds.has(reply.id);
                          return (
                            <li key={reply.id}>
                              <CommentRow
                                comment={reply}
                                postId={postId}
                                isAuthor={isAuthor}
                                isCollapsed={isReplyCollapsed}
                                onToggleCollapsed={() =>
                                  toggleCollapsed(reply.id)
                                }
                                onReply={
                                  isPublished
                                    ? () => setReplyingToId(reply.id)
                                    : undefined
                                }
                                onMarkedUnread={() =>
                                  suppressFromAutoRead(reply.id)
                                }
                              />
                              {!isReplyCollapsed &&
                                replyingToId === reply.id && (
                                  <div className="mt-2">
                                    <CommentForm
                                      postId={postId}
                                      parentId={reply.id}
                                      replyingToName={
                                        reply.deletedAt
                                          ? undefined
                                          : reply.authorName
                                      }
                                      autoFocus
                                      onPosted={() => setReplyingToId(null)}
                                      onCancel={() => setReplyingToId(null)}
                                      isAuthor={isAuthor}
                                    />
                                  </div>
                                )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
            </li>
          );
        })}
      </ul>

      {isPublished && (
        <CommentForm
          postId={postId}
          isAuthor={isAuthor}
          heading="Write a reply"
        />
      )}
    </section>
  );
}
