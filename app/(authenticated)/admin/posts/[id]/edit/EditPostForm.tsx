"use client";

import {
  Fragment,
  startTransition,
  useActionState,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { flushSync } from "react-dom";
import {
  saveOrPublishPost,
  type SavePostState,
} from "@/lib/actions/posts";
import { saveOrPublishGallery } from "@/lib/actions/galleries";
import { useUnsavedChangesGuard } from "@/lib/useUnsavedChangesGuard";
import Button from "@/components/Button";
import FormError from "@/components/FormError";
import SanitizedMarkdown, { type MarkdownPhoto } from "@/lib/sanitize";
import { cn } from "@/lib/cn";
import type { LocationValue } from "./LocationPicker";

const initialState: SavePostState = {};

// Exposed to EditPostClient so PhotoManager's per-photo "insert link"
// button (which lives in a sibling component, not this one) can reach
// into the body textarea without lifting its value all the way up —
// EditPostForm stays the sole owner of bodyValue/tab state.
export interface EditPostFormHandle {
  insertPhotoLink: (photoIndex: number) => void;
}

const fieldClass =
  "rounded-xl border-2 border-line px-4 py-3 w-full outline-none focus:border-brand";

// Losing typed progress to a surprise redirect (mobile Safari can evict
// the (deliberately non-persistent, see lib/session.ts) session cookie
// under memory pressure while the tab's backgrounded, which sends the
// very next Save/Publish click straight to /login and unmounts this whole
// form) is worse than the cost of a periodic background save, so this
// polls for unsaved changes and saves them on the same interval
// regardless of whether the author happens to pause typing.
const AUTOSAVE_INTERVAL_MS = 10_000;

// A <textarea>'s value (and what a real form submission serializes it as)
// is always LF-only — the HTML spec normalizes CRLF/CR out of it. Doing
// the same here keeps the client-side "unsaved changes" comparison from
// permanently disagreeing with what the server actually saves whenever a
// post's body happens to contain CR characters (e.g. pasted from an
// external, Windows-style editor): without this, that first Save would
// leave `bodyValue` holding the original CRLF text forever, permanently
// mismatching the server's LF-only baseline even though nothing was lost.
function normalizeNewlines(value: string) {
  return value.replace(/\r\n?/g, "\n");
}

export default function EditPostForm({
  ref,
  postId,
  kind = "post",
  title,
  body,
  publishedAt,
  skipNotification,
  photos,
  locations,
}: {
  ref?: Ref<EditPostFormHandle>;
  postId: string;
  kind?: "post" | "gallery";
  title: string;
  body: string;
  publishedAt: Date | null;
  skipNotification: boolean;
  photos: MarkdownPhoto[];
  locations: LocationValue[];
}) {
  const isPublished = publishedAt !== null;
  const boundSaveOrPublish = (
    kind === "gallery" ? saveOrPublishGallery : saveOrPublishPost
  ).bind(null, postId);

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
  const [bodyValue, setBodyValue] = useState(() => normalizeNewlines(body));
  const [tab, setTab] = useState<"write" | "preview">("write");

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
  const [baseline, setBaseline] = useState({
    title,
    body: normalizeNewlines(body),
  });
  const [lastSeenState, setLastSeenState] = useState(state);
  if (state !== lastSeenState) {
    setLastSeenState(state);
    if (state.savedTitle !== undefined) {
      setBaseline({
        title: state.savedTitle,
        body: normalizeNewlines(state.savedBody ?? ""),
      });
    }
  }
  // .trim() on the title side only: the server trims title before saving
  // (never body), so comparing the raw input against a trimmed baseline
  // would otherwise flag "unsaved changes" from incidental whitespace
  // alone, right after a save that just succeeded.
  const dirty = titleValue.trim() !== baseline.title || bodyValue !== baseline.body;

  useUnsavedChangesGuard(dirty);

  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Refs, not `dirty`/`titleValue`/`pending` directly — the interval
  // below is set up once (empty dep array) so it isn't torn down and
  // recreated every keystroke; reading through a ref at fire time always
  // sees the latest values instead of whatever they were on mount. Same
  // pattern as LocationPicker.tsx's valueRef/onChangeRef.
  const dirtyRef = useRef(dirty);
  const titleValueRef = useRef(titleValue);
  const pendingRef = useRef(pending);
  useEffect(() => {
    dirtyRef.current = dirty;
    titleValueRef.current = titleValue;
    pendingRef.current = pending;
  });

  useEffect(() => {
    const interval = setInterval(() => {
      // No title yet means nothing autosave-able (the server rejects an
      // empty title outright), and skipping while a save/publish is
      // already in flight avoids stacking a second submission on top of
      // one still in progress.
      if (!dirtyRef.current || titleValueRef.current.trim() === "" || pendingRef.current) {
        return;
      }
      const form = formRef.current;
      if (!form) return;
      const formData = new FormData(form);
      formData.set("intent", "save");
      startTransition(() => {
        formAction(formData);
      });
    }, AUTOSAVE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [formAction]);

  // A one-shot undo for the last photo-link insertion, deliberately NOT
  // built on the textarea's native undo stack (document.execCommand
  // insertText, tried first): Firefox doesn't reliably hand Ctrl+Z for a
  // plain <textarea> to the field's own edit history the way it does for
  // contentEditable, so that approach silently didn't work there. This
  // snapshot-based version works identically in every browser because it
  // doesn't depend on browser undo internals at all — cursor is where the
  // link was inserted, so undo can restore focus there too.
  const [pendingUndo, setPendingUndo] = useState<{ value: string; cursor: number } | null>(
    null,
  );

  function undoLastPhotoLink() {
    if (!pendingUndo) return;
    const { value, cursor } = pendingUndo;
    flushSync(() => {
      setBodyValue(value);
      setPendingUndo(null);
    });
    const el = textareaRef.current;
    if (el) {
      el.focus();
      el.setSelectionRange(cursor, cursor);
    }
  }

  useImperativeHandle(
    ref,
    () => ({
      // Wraps the current selection as [caption](photo:N), or inserts a
      // placeholder caption at the cursor when nothing's selected — either
      // way it leaves the caption text selected afterward so typing over
      // it renames it in place.
      insertPhotoLink(photoIndex: number) {
        const el = textareaRef.current;
        if (!el) return;

        // flushSync forces the tab switch to actually land in the DOM
        // before anything below runs — focus() is a silent no-op on a
        // still-display:none textarea, which is what the Preview tab does
        // to this element.
        flushSync(() => setTab("write"));
        el.focus();

        // Captured up front, before anything below mutates el.value — this
        // is exactly the pre-insertion snapshot undoLastPhotoLink restores.
        const originalValue = el.value;
        const start = el.selectionStart ?? originalValue.length;
        const end = el.selectionEnd ?? originalValue.length;
        const selected = originalValue.slice(start, end);
        const caption = selected || "photo";
        const linkText = `[${caption}](photo:${photoIndex + 1})`;

        const before = originalValue.slice(0, start);
        const after = originalValue.slice(end);
        // Only pad the no-selection (placeholder-caption) case — wrapping
        // an actual selection never adds characters outside its own
        // boundaries, so the surrounding spacing was already correct.
        // Without this, inserting at a cursor sitting right after a word
        // (or before one) glued the new link straight onto it.
        const leadingSpace = !selected && before.length > 0 && !/\s$/.test(before) ? " " : "";
        const trailingSpace = !selected && after.length > 0 && !/^\s/.test(after) ? " " : "";
        const textToInsert = `${leadingSpace}${linkText}${trailingSpace}`;
        const newValue = before + textToInsert + after;

        flushSync(() => {
          setBodyValue(newValue);
          setPendingUndo({ value: originalValue, cursor: start });
        });

        if (selected) {
          const cursor = start + textToInsert.length;
          el.setSelectionRange(cursor, cursor);
        } else {
          const captionStart = start + leadingSpace.length + 1; // past the opening "["
          el.setSelectionRange(captionStart, captionStart + caption.length);
        }
      },
    }),
    [],
  );

  return (
    // Save and Publish are the same action, distinguished by which
    // button's name="intent" value gets included in the submitted
    // FormData — so they always submit the SAME title/body fields
    // (clicking Publish always saves whatever's currently typed) and
    // share one error/pending state. data-skip-unsaved-guard: submitting
    // this exact form is how "unsaved changes" get saved, not lost.
    <form
      ref={formRef}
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
      {locations.map((loc, i) => (
        <Fragment key={i}>
          <input type="hidden" name="latitude" value={loc.latitude} />
          <input type="hidden" name="longitude" value={loc.longitude} />
          <input type="hidden" name="locationLabel" value={loc.label} />
        </Fragment>
      ))}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-subtle">
            {kind === "gallery" ? "Description (Markdown)" : "Body (Markdown)"}
          </span>
          <div className="flex rounded-lg border-2 border-line p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setTab("write")}
              className={cn(
                "rounded-md px-2.5 py-1 transition-colors",
                tab === "write" ? "bg-brand text-white" : "text-subtle hover:text-ink",
              )}
            >
              Write
            </button>
            <button
              type="button"
              onClick={() => setTab("preview")}
              className={cn(
                "rounded-md px-2.5 py-1 transition-colors",
                tab === "preview" ? "bg-brand text-white" : "text-subtle hover:text-ink",
              )}
            >
              Preview
            </button>
          </div>
        </div>
        {/* Kept mounted (just visually hidden) rather than unmounted while
            on the Preview tab — this is the only place "body" is a real
            form field, so removing it from the DOM would submit an empty
            body on Save/Publish if the author forgets to switch back. */}
        <textarea
          ref={textareaRef}
          name="body"
          value={bodyValue}
          onChange={(e) => {
            setBodyValue(e.target.value);
            // Any further real typing retires the photo-link undo — a
            // later Ctrl+Z here should mean "undo what I just typed"
            // (ordinary browser/native behavior for genuine keystrokes,
            // untouched by any of this), not "re-remove that old link."
            setPendingUndo(null);
          }}
          onKeyDown={(e) => {
            const isUndoShortcut =
              (e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z";
            if (isUndoShortcut && pendingUndo) {
              e.preventDefault();
              undoLastPhotoLink();
            }
          }}
          rows={16}
          // text-base, not text-sm, below md: iOS Safari auto-zooms the
          // whole page on focusing any input/textarea with a computed
          // font-size under 16px, which text-sm's 14px triggers — jarring
          // mid-type on a phone. 16px is the threshold, so text-base (also
          // this codebase's default body size) is the smallest safe size;
          // desktop keeps the more compact monospace text-sm since there's
          // no zoom behavior to guard against there.
          className={cn(
            `${fieldClass} font-mono text-base md:text-sm`,
            tab !== "write" && "hidden",
          )}
        />
        {pendingUndo && (
          <div className="flex items-center gap-2 text-sm text-brand-dark bg-brand-tint rounded-lg px-3 py-2">
            <span>Photo link added.</span>
            <button
              type="button"
              onClick={undoLastPhotoLink}
              className="font-bold underline underline-offset-2 hover:text-brand"
            >
              Undo
            </button>
          </div>
        )}
        {/* No overflow-y-auto on this box: that would force it into a
            clipping container on both axes, cutting off the photo-link
            hover preview (lib/sanitize.tsx's PhotoLink), which pops
            upward past the box's own edge via absolute positioning. */}
        {tab === "preview" && (
          <div className={cn(fieldClass, "min-h-[24rem]")}>
            {bodyValue.trim() === "" ? (
              <p className="text-subtle text-sm">Nothing to preview yet.</p>
            ) : (
              <SanitizedMarkdown body={bodyValue} photos={photos} />
            )}
          </div>
        )}
      </div>
      {!isPublished ? (
        // Only meaningful pre-publish — the notification (or lack of one)
        // fires exactly once, atomically, the moment this post first
        // publishes (lib/actions/posts.ts's claimNotificationAndSend), so
        // there's nothing left for this checkbox to control afterward.
        <label className="flex items-center gap-2 text-sm font-semibold text-subtle">
          <input
            type="checkbox"
            name="skipNotification"
            value="1"
            defaultChecked={skipNotification}
            className="accent-brand"
          />
          Don&apos;t notify subscribers about this post
        </label>
      ) : (
        // Not rendered as a checkbox once published (nothing left to
        // decide), but still submitted as a hidden field when true so an
        // ordinary Save on an already-published post can't silently flip
        // it back to false just because the interactive control is gone.
        skipNotification && (
          <input type="hidden" name="skipNotification" value="1" />
        )
      )}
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
        {/* Distinct from the button labels above (which only reflect a
            click on that specific button) — this reflects the background
            autosave interval, so the author has some indication their
            typing is being captured even if they never touch Save. */}
        {pending && pendingIntent === null ? (
          <span className="text-xs text-subtle font-semibold">Saving…</span>
        ) : (
          !dirty &&
          titleValue.trim() !== "" && (
            <span className="text-xs text-subtle font-semibold">All changes saved</span>
          )
        )}
      </div>
    </form>
  );
}
