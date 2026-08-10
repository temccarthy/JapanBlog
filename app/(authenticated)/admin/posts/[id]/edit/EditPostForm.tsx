"use client";

import { useActionState } from "react";
import { updatePost, type UpdatePostState } from "@/lib/actions/posts";

const initialState: UpdatePostState = {};

export default function EditPostForm({
  postId,
  title,
  body,
}: {
  postId: string;
  title: string;
  body: string;
}) {
  const boundUpdatePost = updatePost.bind(null, postId);
  const [state, formAction, pending] = useActionState(
    boundUpdatePost,
    initialState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span>Title</span>
        <input
          type="text"
          name="title"
          defaultValue={title}
          required
          className="border rounded px-3 py-2 w-full"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span>Body (Markdown)</span>
        <textarea
          name="body"
          defaultValue={body}
          rows={16}
          className="border rounded px-3 py-2 font-mono text-sm w-full"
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
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
