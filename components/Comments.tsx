"use client";

import { formatDateTimeJapan, formatRelative } from "@/lib/format-date";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteComment, markCommentUnread } from "@/lib/actions/comments";
import { groupComments, type Comment } from "@/lib/group-comments";
import CommentForm from "@/components/CommentForm";
import UnreadCommentTracker from "@/components/UnreadCommentTracker";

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
      className="scroll-mt-20 rounded-xl bg-brand-tint/40 p-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 sm:gap-3 mb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={isCollapsed ? "Expand comment" : "Collapse comment"}
            aria-expanded={!isCollapsed}
            className="shrink-0 size-4 flex items-center justify-center rounded border border-line text-xs font-bold leading-none text-subtle hover:text-body hover:border-subtle transition-colors"
          >
            {isCollapsed ? "+" : "−"}
          </button>
          <p className="font-bold text-sm truncate">
            {isDeleted ? "[deleted]" : comment.authorName}
          </p>
          {!isDeleted && comment.byAuthor && (
            <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-brand bg-brand-tint rounded-full px-1.5 py-0.5">
              Author
            </span>
          )}
          {isCollapsed && !!replyCount && (
            <span className="text-xs text-subtle shrink-0">
              ({replyCount} {replyCount === 1 ? "reply" : "replies"})
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <time
            className="text-xs text-subtle"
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
                if (!window.confirm("Delete this comment? This can't be undone.")) {
                  e.preventDefault();
                }
              }}
            >
              <button
                type="submit"
                className="text-xs font-bold text-red-600 hover:text-red-700 transition-colors"
              >
                Delete
              </button>
            </form>
          )}
        </div>
      </div>
      {!isCollapsed && (
        <>
          <p className="text-sm whitespace-pre-wrap">
            {isDeleted ? "[deleted]" : comment.body}
          </p>
          {!isDeleted && onReply && (
            <button
              type="button"
              onClick={onReply}
              className="mt-2 text-xs font-bold text-brand hover:text-brand-dark transition-colors"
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
  // page hash links need nothing extra (no loading state, Next scrolls).
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#comment-")) return;
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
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
            c.readAt === null && !c.byAuthor && !suppressedFromAutoRead.has(c.id),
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
    <section className="mt-10 border-t border-line pt-6">
      {isAuthor && <UnreadCommentTracker unreadIds={unreadIds} />}
      <h2 className="text-lg font-extrabold mb-1">
        {totalCount === 0 ? "Comments" : `Comments (${totalCount})`}
      </h2>
      <p className="text-xs text-subtle mb-4">
        Anyone with the password can see comments.
      </p>

      {totalCount === 0 && (
        <p className="text-sm text-subtle mb-4">No comments yet.</p>
      )}

      <ul className="flex flex-col gap-4 mb-6">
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
              {!isCollapsed && replyingToId === comment.id && (
                <div className="mt-2 ml-4 md:ml-8">
                  <CommentForm
                    postId={postId}
                    parentId={comment.id}
                    autoFocus
                    submitLabel="Post reply"
                    onPosted={() => setReplyingToId(null)}
                    onCancel={() => setReplyingToId(null)}
                    isAuthor={isAuthor}
                  />
                </div>
              )}
              {!isCollapsed && comment.replies.length > 0 && (
                <ul className="mt-3 ml-4 md:ml-8 flex flex-col gap-3">
                  {comment.replies.map((reply) => {
                    const isReplyCollapsed = collapsedIds.has(reply.id);
                    return (
                      <li key={reply.id}>
                        <CommentRow
                          comment={reply}
                          postId={postId}
                          isAuthor={isAuthor}
                          isCollapsed={isReplyCollapsed}
                          onToggleCollapsed={() => toggleCollapsed(reply.id)}
                          onReply={
                            isPublished ? () => setReplyingToId(reply.id) : undefined
                          }
                          onMarkedUnread={() => suppressFromAutoRead(reply.id)}
                        />
                        {!isReplyCollapsed && replyingToId === reply.id && (
                          <div className="mt-2 ml-4 md:ml-8">
                            <CommentForm
                              postId={postId}
                              parentId={reply.id}
                              autoFocus
                              submitLabel="Post reply"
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
            </li>
          );
        })}
      </ul>

      {isPublished && <CommentForm postId={postId} isAuthor={isAuthor} />}
    </section>
  );
}
