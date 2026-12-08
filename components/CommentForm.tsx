"use client";

import { useActionState, useEffect, useRef } from "react";
import { createComment, type CommentFormState } from "@/lib/actions/comments";
import Button from "@/components/Button";
import FormError from "@/components/FormError";

const initialState: CommentFormState = {};

const NAME_STORAGE_KEY = "commenter-name";

// Storage can throw (private windows, blocked site data), and the form has
// to work without it, so every access is guarded.
function readSavedName(): string {
  try {
    return localStorage.getItem(NAME_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function prefillName(input: HTMLInputElement | null) {
  if (input && !input.value) input.value = readSavedName();
}

function saveName(name: string) {
  try {
    localStorage.setItem(NAME_STORAGE_KEY, name);
  } catch {
    // Remembering the name is a convenience only.
  }
}

// Shared by the top-level "new comment" form and every per-comment reply
// form in Comments.tsx — same fields, same submit-state handling, just a
// different (optional) parentId and what happens after a successful post.
export default function CommentForm({
  postId,
  parentId,
  autoFocus,
  submitLabel = "Post reply",
  heading,
  replyingToName,
  onPosted,
  onCancel,
  isAuthor,
}: {
  postId: string;
  parentId?: string;
  autoFocus?: boolean;
  submitLabel?: string;
  // The top-level form carries a heading; reply forms say who they answer.
  heading?: string;
  replyingToName?: string;
  onPosted?: () => void;
  // Only reply forms pass this. They open on demand, so they need a way to
  // close without posting. The top-level form is always shown.
  onCancel?: () => void;
  isAuthor?: boolean;
}) {
  const createCommentForPost = createComment.bind(null, postId);
  const [state, formAction, pending] = useActionState(createCommentForPost, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const wasPending = useRef(false);
  // Read via a ref rather than as a useEffect dependency — onPosted is a
  // fresh closure every render (an inline arrow function from Comments.tsx),
  // so depending on it directly would re-fire this effect on every render
  // instead of only on the pending->not-pending transition it actually cares
  // about.
  const onPostedRef = useRef(onPosted);
  useEffect(() => {
    onPostedRef.current = onPosted;
  });

  // useActionState's form stays mounted across submissions (it's not
  // remounted the way a redirect-driven form would be), so a successful
  // post leaves the just-submitted name/body sitting in the inputs unless
  // something clears them explicitly — reset on the pending->not-pending
  // transition when it didn't end in an error.
  // The commenter's name is remembered from their last comment, so they
  // don't retype it on every comment and reply. Set on the DOM node
  // directly (the input is uncontrolled) rather than through state.
  // The author's name is fixed ("Tim"), so it never uses this.
  useEffect(() => {
    if (!isAuthor) prefillName(nameRef.current);
  }, [isAuthor]);

  useEffect(() => {
    if (wasPending.current && !pending && !state.error) {
      formRef.current?.reset();
      if (!isAuthor) prefillName(nameRef.current);
      onPostedRef.current?.();
    }
    wasPending.current = pending;
  }, [pending, state.error, isAuthor]);

  return (
    <form ref={formRef} action={formAction} className="flex flex-col gap-3">
      {parentId && <input type="hidden" name="parentId" value={parentId} />}
      {heading && <h3 className="text-xl font-bold">{heading}</h3>}
      {replyingToName && (
        <p className="text-sm text-subtle">Replying to {replyingToName}</p>
      )}
      <label className="flex flex-col gap-1">
        <span className="sr-only">Your name</span>
        <input
          ref={nameRef}
          type="text"
          name="authorName"
          onChange={(e) => !isAuthor && saveName(e.target.value)}
          required
          // The author's name is already prefilled below — autofocusing
          // it would land the cursor somewhere they have nothing left to
          // type. Only a non-author (whose name field is actually blank)
          // benefits from starting there.
          autoFocus={autoFocus && !isAuthor}
          maxLength={80}
          placeholder="Your name"
          defaultValue={isAuthor ? "Tim" : undefined}
          className="rounded-xl border-2 border-line bg-surface px-4 py-2 outline-none focus:border-brand"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="sr-only">Write a reply</span>
        <textarea
          name="body"
          placeholder="Write a reply…"
          required
          maxLength={2000}
          rows={3}
          autoFocus={autoFocus && isAuthor}
          className="rounded-xl border-2 border-line bg-surface px-4 py-2 outline-none focus:border-brand resize-y"
        />
      </label>
      <FormError message={state.error} />
      <div className="flex gap-2">
        <Button type="submit" disabled={pending} size="sm">
          {pending ? "Posting…" : submitLabel}
        </Button>
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
