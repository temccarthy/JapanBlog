"use client";

import { useActionState, useEffect, useRef } from "react";
import { createComment, deleteComment, type CommentFormState } from "@/lib/actions/comments";
import Button from "@/components/Button";
import FormError from "@/components/FormError";

export interface CommentData {
  id: string;
  authorName: string;
  body: string;
  createdAt: Date;
}

const initialState: CommentFormState = {};

export default function Comments({
  postId,
  comments,
  isAuthor,
  isPublished,
}: {
  postId: string;
  comments: CommentData[];
  isAuthor: boolean;
  isPublished: boolean;
}) {
  const createCommentForPost = createComment.bind(null, postId);
  const [state, formAction, pending] = useActionState(createCommentForPost, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const wasPending = useRef(false);

  // useActionState's form stays mounted across submissions (it's not
  // remounted the way a redirect-driven form would be), so a successful
  // post leaves the just-submitted name/body sitting in the inputs unless
  // something clears them explicitly — reset on the pending->not-pending
  // transition when it didn't end in an error.
  useEffect(() => {
    if (wasPending.current && !pending && !state.error) {
      formRef.current?.reset();
    }
    wasPending.current = pending;
  }, [pending, state.error]);

  return (
    <section className="mt-10 border-t border-line pt-6">
      <h2 className="text-lg font-extrabold mb-4">
        {comments.length === 0
          ? "Comments"
          : `Comments (${comments.length})`}
      </h2>

      {comments.length === 0 && (
        <p className="text-sm text-subtle mb-4">No comments yet.</p>
      )}

      <ul className="flex flex-col gap-4 mb-6">
        {comments.map((comment) => (
          <li key={comment.id} className="rounded-xl bg-brand-tint/40 p-4">
            <div className="flex items-center justify-between gap-3 mb-1">
              <p className="font-bold text-sm">{comment.authorName}</p>
              <div className="flex items-center gap-3 shrink-0">
                <time className="text-xs text-subtle">
                  {comment.createdAt.toLocaleString(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </time>
                {isAuthor && (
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
            <p className="text-sm whitespace-pre-wrap">{comment.body}</p>
          </li>
        ))}
      </ul>

      {isPublished && (
        <form ref={formRef} action={formAction} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Name</span>
            <input
              type="text"
              name="authorName"
              required
              maxLength={80}
              className="rounded-xl border-2 border-line px-4 py-2 outline-none"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Comment</span>
            <textarea
              name="body"
              required
              maxLength={2000}
              rows={3}
              className="rounded-xl border-2 border-line px-4 py-2 outline-none resize-y"
            />
          </label>
          <FormError message={state.error} />
          <Button type="submit" disabled={pending} size="sm" className="self-start">
            {pending ? "Posting…" : "Post comment"}
          </Button>
        </form>
      )}
    </section>
  );
}
