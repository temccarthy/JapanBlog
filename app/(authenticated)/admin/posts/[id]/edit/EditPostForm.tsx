"use client";

import { useActionState, useRef, useState } from "react";
import {
  saveOrPublishPost,
  type SavePostState,
} from "@/lib/actions/posts";
import { useUnsavedChangesGuard } from "@/lib/useUnsavedChangesGuard";
import Button from "@/components/Button";
import { CloseIcon } from "@/components/icons";

const initialState: SavePostState = {};

const fieldClass =
  "rounded-xl border-2 border-line px-4 py-3 w-full outline-none focus:border-brand";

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

  const [titleValue, setTitleValue] = useState(title);
  const [bodyValue, setBodyValue] = useState(body);
  // The last-saved baseline comes straight from the action's own result —
  // whatever it just wrote to the DB — rather than a separate piece of
  // state a effect has to keep in sync after the fact. Falls back to the
  // initial props before any save has happened yet.
  const savedTitle = state.savedTitle ?? title;
  const savedBody = state.savedBody ?? body;
  // .trim() on the title side only: the server trims title before saving
  // (never body), so comparing the raw input against a trimmed baseline
  // would otherwise flag "unsaved changes" from incidental whitespace
  // alone, right after a save that just succeeded.
  const dirty = titleValue.trim() !== savedTitle || bodyValue !== savedBody;

  const formRef = useRef<HTMLFormElement>(null);
  useUnsavedChangesGuard(dirty, formRef);

  return (
    // Save and Publish are the same action, distinguished by which
    // button's name="intent" value gets included in the submitted
    // FormData — so they always submit the SAME title/body fields
    // (clicking Publish always saves whatever's currently typed) and
    // share one error/pending state.
    <form ref={formRef} action={formAction} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-subtle">Title</span>
        <input
          type="text"
          name="title"
          value={titleValue}
          onChange={(e) => setTitleValue(e.target.value)}
          required
          autoFocus={title === ""}
          className={fieldClass}
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-subtle">Body (Markdown)</span>
        <textarea
          name="body"
          value={bodyValue}
          onChange={(e) => setBodyValue(e.target.value)}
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
      <div className="flex items-center gap-4 flex-wrap">
        <Button
          type="submit"
          name="intent"
          value="save"
          variant="ghost"
          disabled={pending}
          onClick={() => setPendingIntent("save")}
        >
          {pending && pendingIntent === "save" ? "Saving…" : "Save"}
        </Button>
        {isPublished ? (
          <span className="text-sm text-subtle font-semibold">
            Published {publishedAt?.toLocaleString()}
          </span>
        ) : (
          <Button
            type="submit"
            name="intent"
            value="publish"
            disabled={pending}
            onClick={() => setPendingIntent("publish")}
          >
            {pending && pendingIntent === "publish" ? "Publishing…" : "Publish"}
          </Button>
        )}
      </div>
    </form>
  );
}
