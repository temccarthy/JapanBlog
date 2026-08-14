"use client";

import { useState } from "react";
import { deleteComment } from "@/lib/actions/comments";
import { groupComments, type Comment } from "@/lib/group-comments";
import CommentForm from "@/components/CommentForm";

function CommentRow({
  comment,
  postId,
  isAuthor,
  onReply,
  replyCount,
  isCollapsed,
  onToggleCollapsed,
}: {
  comment: Comment;
  postId: string;
  isAuthor: boolean;
  onReply?: () => void;
  replyCount?: number;
  isCollapsed: boolean;
  onToggleCollapsed: () => void;
}) {
  const isDeleted = comment.deletedAt !== null;

  return (
    <div className="rounded-xl bg-brand-tint/40 p-4">
      <div className="flex items-center justify-between gap-3 mb-1">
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
          <time className="text-xs text-subtle">
            {comment.createdAt.toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </time>
          {isAuthor && !isDeleted && (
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
  // Collapsed state is purely local/ephemeral — resets on reload, which is
  // fine (and simpler than persisting it) since it's a reading aid, not
  // data. Collapsing a comment hides its body and, for a top-level
  // comment, its replies too — a reply has no children of its own to hide.
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const grouped = groupComments(comments);
  const totalCount = comments.length;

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
      <h2 className="text-lg font-extrabold mb-1">
        {totalCount === 0 ? "Comments" : `Comments (${totalCount})`}
      </h2>
      <p className="text-xs text-subtle mb-4">
        Only the blog author can delete comments.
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
              />
              {!isCollapsed && replyingToId === comment.id && (
                <div className="mt-2 ml-4 md:ml-8">
                  <CommentForm
                    postId={postId}
                    parentId={comment.id}
                    autoFocus
                    submitLabel="Post reply"
                    onPosted={() => setReplyingToId(null)}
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
                        />
                        {!isReplyCollapsed && replyingToId === reply.id && (
                          <div className="mt-2 ml-4 md:ml-8">
                            <CommentForm
                              postId={postId}
                              parentId={reply.id}
                              autoFocus
                              submitLabel="Post reply"
                              onPosted={() => setReplyingToId(null)}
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

      {isPublished && <CommentForm postId={postId} />}
    </section>
  );
}
