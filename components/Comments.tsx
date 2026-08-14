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
}: {
  comment: Comment;
  postId: string;
  isAuthor: boolean;
  onReply?: () => void;
}) {
  const isDeleted = comment.deletedAt !== null;

  return (
    <div className="rounded-xl bg-brand-tint/40 p-4">
      <div className="flex items-center justify-between gap-3 mb-1">
        <p className="font-bold text-sm">{isDeleted ? "[deleted]" : comment.authorName}</p>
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
  const grouped = groupComments(comments);
  const totalCount = comments.length;

  return (
    <section className="mt-10 border-t border-line pt-6">
      <h2 className="text-lg font-extrabold mb-4">
        {totalCount === 0 ? "Comments" : `Comments (${totalCount})`}
      </h2>

      {totalCount === 0 && (
        <p className="text-sm text-subtle mb-4">No comments yet.</p>
      )}

      <ul className="flex flex-col gap-4 mb-6">
        {grouped.map((comment) => (
          <li key={comment.id}>
            <CommentRow
              comment={comment}
              postId={postId}
              isAuthor={isAuthor}
              onReply={
                isPublished ? () => setReplyingToId(comment.id) : undefined
              }
            />
            {replyingToId === comment.id && (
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
            {comment.replies.length > 0 && (
              <ul className="mt-3 ml-4 md:ml-8 flex flex-col gap-3">
                {comment.replies.map((reply) => (
                  <li key={reply.id}>
                    <CommentRow
                      comment={reply}
                      postId={postId}
                      isAuthor={isAuthor}
                      onReply={
                        isPublished ? () => setReplyingToId(reply.id) : undefined
                      }
                    />
                    {replyingToId === reply.id && (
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
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>

      {isPublished && <CommentForm postId={postId} />}
    </section>
  );
}
