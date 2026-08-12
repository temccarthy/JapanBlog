"use client";

import { useActionState, useState } from "react";
import {
  saveOrPublishPost,
  type SavePostState,
} from "@/lib/actions/posts";

const initialState: SavePostState = {};

export default function EditPostForm({
  postId,
  title,
  body,
  publishedAt,
}: {
  postId: string;
  title: string;
  body: string;
  publishedAt: Date | null;
}) {
  const isPublished = publishedAt !== null;
  const boundSaveOrPublish = saveOrPublishPost.bind(null, postId);

  const [state, formAction, pending] = useActionState(
    boundSaveOrPublish,
    initialState,
  );
  // pending is shared across both buttons (one action, one transition); this
  // tracks which one was clicked so only that button's label changes.
  const [pendingIntent, setPendingIntent] = useState<"save" | "publish" | null>(
    null,
  );

  return (
    // Save and Publish are the same action, distinguished by which
    // button's name="intent" value gets included in the submitted
    // FormData — so they always submit the SAME title/body fields
    // (clicking Publish always saves whatever's currently typed) and
    // share one error/pending state.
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
      <div className="flex items-center gap-4">
        <button
          type="submit"
          name="intent"
          value="save"
          disabled={pending}
          onClick={() => setPendingIntent("save")}
          className="border rounded px-3 py-2 font-medium disabled:opacity-50"
        >
          {pending && pendingIntent === "save" ? "Saving…" : "Save"}
        </button>
        {isPublished ? (
          <span className="text-sm text-gray-600">
            Published {publishedAt?.toLocaleString()}
          </span>
        ) : (
          <button
            type="submit"
            name="intent"
            value="publish"
            disabled={pending}
            onClick={() => setPendingIntent("publish")}
            className="border rounded px-3 py-2 font-medium disabled:opacity-50"
          >
            {pending && pendingIntent === "publish" ? "Publishing…" : "Publish"}
          </button>
        )}
      </div>
    </form>
  );
}
