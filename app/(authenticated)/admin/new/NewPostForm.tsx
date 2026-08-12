"use client";

import { useActionState } from "react";
import { createPost, type CreatePostState } from "@/lib/actions/posts";
import Button from "@/components/Button";
import { CloseIcon } from "@/components/icons";

const initialState: CreatePostState = {};

const fieldClass =
  "rounded-xl border-2 border-line px-4 py-3 w-full outline-none focus:border-brand";

export default function NewPostForm() {
  const [state, formAction, pending] = useActionState(
    createPost,
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-subtle">Title</span>
        <input
          type="text"
          name="title"
          required
          autoFocus
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-subtle">Body (Markdown)</span>
        <textarea
          name="body"
          rows={16}
          className={`${fieldClass} font-mono text-sm`}
        />
      </label>
      {state.error && (
        <p role="alert" className="flex items-center gap-2 text-sm font-semibold text-red-600">
          <CloseIcon className="size-4 shrink-0" />
          {state.error}
        </p>
      )}
      <p className="text-sm text-subtle -mt-1">
        Photos can be added on the next screen, once the post exists.
      </p>
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create post"}
      </Button>
    </form>
  );
}
