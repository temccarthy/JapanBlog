"use client";

import { useActionState } from "react";
import {
  updatePost,
  saveAndPublishPost,
  type UpdatePostState,
  type SaveAndPublishState,
} from "@/lib/actions/posts";

const initialSaveState: UpdatePostState = {};
const initialPublishState: SaveAndPublishState = {};

export default function EditPostForm({
  postId,
  title,
  body,
  isPublished,
  publishedAt,
}: {
  postId: string;
  title: string;
  body: string;
  isPublished: boolean;
  publishedAt: Date | null;
}) {
  const boundUpdatePost = updatePost.bind(null, postId);
  const boundSaveAndPublish = saveAndPublishPost.bind(null, postId);

  const [saveState, saveAction, savePending] = useActionState(
    boundUpdatePost,
    initialSaveState,
  );
  const [publishState, publishAction, publishPending] = useActionState(
    boundSaveAndPublish,
    initialPublishState,
  );

  const pending = savePending || publishPending;
  const error = saveState.error ?? publishState.error;

  return (
    // action defaults to Save (the safer no-JS fallback); Publish
    // overrides via its own formAction below, submitting the SAME title/
    // body fields — clicking Publish always saves whatever's currently
    // typed, never just whatever was last explicitly Saved.
    <form action={saveAction} className="flex flex-col gap-4">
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
      {error && (
        <p role="alert" className="text-red-600 text-sm">
          {error}
        </p>
      )}
      <div className="flex items-center gap-4">
        <button
          type="submit"
          formAction={saveAction}
          disabled={pending}
          className="border rounded px-3 py-2 font-medium disabled:opacity-50"
        >
          {savePending ? "Saving…" : "Save"}
        </button>
        {isPublished ? (
          <span className="text-sm text-gray-600">
            Published {publishedAt?.toLocaleString()}
          </span>
        ) : (
          <button
            type="submit"
            formAction={publishAction}
            disabled={pending}
            className="border rounded px-3 py-2 font-medium disabled:opacity-50"
          >
            {publishPending ? "Publishing…" : "Publish"}
          </button>
        )}
      </div>
    </form>
  );
}
