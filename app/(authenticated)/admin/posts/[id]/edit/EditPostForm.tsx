"use client";

import { useActionState, useState } from "react";
import {
  saveOrPublishPost,
  type SavePostState,
} from "@/lib/actions/posts";
import { useUnsavedChangesGuard } from "@/lib/useUnsavedChangesGuard";
import Button from "@/components/Button";
import FormError from "@/components/FormError";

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

  // The last-saved baseline, sourced from the action's own result — but
  // only advanced forward when a submission actually wrote something
  // (state.savedTitle is only ever set on success). A later submission
  // that *fails* (e.g. blanking the title) still returns a fresh state
  // object with no savedTitle/savedBody — falling back to the original
  // page-load props in that case, instead of holding onto the last real
  // baseline, would silently forget an earlier successful save and could
  // produce a wrong dirty reading afterward.
  //
  // This is React's documented "adjust state during rendering" pattern
  // (not an effect — effects run after paint, and setState there would
  // trigger an extra, avoidable re-render): guarded by comparing against
  // the previous `state` so the setState calls only ever fire on an
  // actual action result changing, not on every render.
  const [baseline, setBaseline] = useState({ title, body });
  const [lastSeenState, setLastSeenState] = useState(state);
  if (state !== lastSeenState) {
    setLastSeenState(state);
    if (state.savedTitle !== undefined) {
      setBaseline({ title: state.savedTitle, body: state.savedBody ?? "" });
    }
  }
  // .trim() on the title side only: the server trims title before saving
  // (never body), so comparing the raw input against a trimmed baseline
  // would otherwise flag "unsaved changes" from incidental whitespace
  // alone, right after a save that just succeeded.
  const dirty = titleValue.trim() !== baseline.title || bodyValue !== baseline.body;

  useUnsavedChangesGuard(dirty);

  return (
    // Save and Publish are the same action, distinguished by which
    // button's name="intent" value gets included in the submitted
    // FormData — so they always submit the SAME title/body fields
    // (clicking Publish always saves whatever's currently typed) and
    // share one error/pending state. data-skip-unsaved-guard: submitting
    // this exact form is how "unsaved changes" get saved, not lost.
    <form
      action={formAction}
      data-skip-unsaved-guard
      className="flex flex-col gap-4"
    >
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
      <FormError message={state.error} />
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
