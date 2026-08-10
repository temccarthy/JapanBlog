"use client";

import { useActionState } from "react";
import { createPost, type CreatePostState } from "@/lib/actions/posts";

const initialState: CreatePostState = {};

export default function NewPostForm() {
  const [state, formAction, pending] = useActionState(
    createPost,
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span>Title</span>
        <input
          type="text"
          name="title"
          required
          autoFocus
          className="border rounded px-3 py-2 w-full"
        />
      </label>
      {state.error && (
        <p role="alert" className="text-red-600 text-sm">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="border rounded px-3 py-2 font-medium disabled:opacity-50"
      >
        {pending ? "Creating…" : "Create post"}
      </button>
    </form>
  );
}
