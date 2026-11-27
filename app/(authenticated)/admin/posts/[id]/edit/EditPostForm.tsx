"use client";

import OverflowMenu from "@/components/OverflowMenu";
import { formatDate } from "@/lib/format-date";
import {
  Fragment,
  startTransition,
  useCallback,
  useActionState,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import { flushSync } from "react-dom";
import {
  saveOrPublishContent,
  unpublishContent,
  cancelContentSchedule,
} from "@/lib/actions/content";
import type { SaveContentState } from "@/lib/content-kind";
import { useUnsavedChangesGuard } from "@/lib/useUnsavedChangesGuard";
import { useKeyboardLikelyOpen } from "@/lib/useKeyboardLikelyOpen";
import Button from "@/components/Button";
import { splitWrapperClass, splitMainClass } from "@/components/splitButton";
import ScheduleDialog from "@/components/ScheduleDialog";
import ScheduledLabel from "@/components/ScheduledLabel";
import FormError from "@/components/FormError";
import SanitizedMarkdown, { type MarkdownMedia } from "@/lib/sanitize";
import { cn } from "@/lib/cn";
import { linkedCaptions, remapPhotoLinks } from "@/lib/photo-link";
import type { MediaOrderChange } from "@/lib/media";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import { LinkIcon } from "@/components/icons";
import type { LocationValue } from "./LocationPicker";

const initialState: SaveContentState = {};

// Exposed to EditPostClient so MediaManager's per-item "insert link"
// button (which lives in a sibling component, not this one) can reach
// into the body textarea without lifting its value all the way up —
// EditPostForm stays the sole owner of bodyValue/tab state.
export interface EditPostFormHandle {
  insertPhotoLink: (photoIndex: number) => void;
  // Captions of the body's links to media item `mediaNumber` (1-based).
  linkedCaptions: (mediaNumber: number) => string[];
  // Rewrites the typed body's photo links after media went from oldIds to
  // newIds. Local only: the server renumbers the stored body in the same
  // statement as the reorder/remove (lib/media-attachments.ts).
  remapLocal: (oldIds: string[], newIds: string[]) => void;
  // Runs a reorder/remove (`assumedOld` = the order the caller assumed) once
  // no save is in flight, with saving paused meanwhile, then adopts the
  // stored body and revision as the saved baseline, or flags a conflict when
  // another device changed the item since this tab last synced. Errors from
  // `run` propagate to the caller.
  commitMediaChange: (
    assumedOld: string[],
    run: () => Promise<MediaOrderChange | null>,
  ) => Promise<void>;
  // Read by EditPostClient's freshness check (015-edit-conflicts/plan.md §3).
  syncState: () => { revision: number; dirty: boolean; pending: boolean };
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
  scheduledAt,
  skipNotification,
  media,
  locations,
  revision,
  stale = false,
  loadingLatest = false,
  onLoadLatest,
}: {
  ref?: Ref<EditPostFormHandle>;
  postId: string;
  kind?: "post" | "gallery";
  title: string;
  body: string;
  publishedAt: Date | null;
  scheduledAt: Date | null;
  skipNotification: boolean;
  media: MarkdownMedia[];
  locations: LocationValue[];
  revision: number;
  // Another device saved a newer version while this tab had unsaved changes.
  stale?: boolean;
  // A reload of the latest version is in flight; fields are read-only so
  // nothing typed in the meantime is lost when it lands.
  loadingLatest?: boolean;
  onLoadLatest: () => void;
}) {
  const isPublished = publishedAt !== null;
  const boundSaveOrPublish = saveOrPublishContent.bind(null, postId);
  const cancelSchedule = cancelContentSchedule.bind(null, postId);
  const unpublish = unpublishContent.bind(null, postId);
  const keyboardLikelyOpen = useKeyboardLikelyOpen();

  const [state, formAction, pending] = useActionState(boundSaveOrPublish, initialState);
  // pending is shared across both buttons (one action, one transition); this
  // tracks which one was clicked so only that button's label changes.
  // Media changes (reorder/remove) in flight, so this tab's own save can't
  // overlap them: see commitMediaChange.
  const mediaOpsRef = useRef(0);
  const [mediaSyncing, setMediaSyncing] = useState(false);
  // A media change found the stored item newer than this tab's baseline.
  const [mediaConflict, setMediaConflict] = useState(false);
  const idleWaitersRef = useRef<(() => void)[]>([]);
  const [pendingIntent, setPendingIntent] = useState<"save" | "publish" | "schedule" | null>(null);

  const [titleValue, setTitleValue] = useState(title);
  const [bodyValue, setBodyValue] = useState(() => normalizeNewlines(body));
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [linkPickerOpen, setLinkPickerOpen] = useState(false);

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
    revision,
  });
  const [lastSeenState, setLastSeenState] = useState(state);
  if (state !== lastSeenState) {
    setLastSeenState(state);
    if (state.savedTitle !== undefined) {
      setBaseline({
        title: state.savedTitle,
        body: normalizeNewlines(state.savedBody ?? ""),
        revision: state.savedRevision ?? baseline.revision,
      });
    }
  }
  // .trim() on the title side only: the server trims title before saving
  // (never body), so comparing the raw input against a trimmed baseline
  // would otherwise flag "unsaved changes" from incidental whitespace
  // alone, right after a save that just succeeded.
  const dirty = titleValue.trim() !== baseline.title || bodyValue !== baseline.body;

  useUnsavedChangesGuard(dirty);

  // A refused save leaves state.conflict set, and with saving disabled
  // below nothing replaces that state until the form remounts on the latest
  // version, so it stays conflicted until then.
  const conflicted = state.conflict === true || stale || mediaConflict;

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
  const conflictedRef = useRef(conflicted);
  const revisionRef = useRef(baseline.revision);
  useEffect(() => {
    dirtyRef.current = dirty;
    titleValueRef.current = titleValue;
    pendingRef.current = pending;
    conflictedRef.current = conflicted;
    revisionRef.current = baseline.revision;
  });

  // Releases commitMediaChange calls waiting for an in-flight save. Declared
  // after the ref-sync effect so revisionRef already holds the post-save
  // revision when the waiter reads it.
  useEffect(() => {
    if (pending || idleWaitersRef.current.length === 0) return;
    const waiters = idleWaitersRef.current;
    idleWaitersRef.current = [];
    for (const resolve of waiters) resolve();
  });

  function waitForSaveIdle(): Promise<void> {
    if (!pendingRef.current) return Promise.resolve();
    return new Promise((resolve) => idleWaitersRef.current.push(resolve));
  }

  // Submits the form as a plain Save. Skipped with no title (the server
  // rejects an empty one outright) or while a save/publish is already in
  // flight, so a second submission never stacks on top of one in progress.
  const submitSave = useCallback(
    ({ requireDirty }: { requireDirty: boolean }) => {
      if (
        (requireDirty && !dirtyRef.current) ||
        titleValueRef.current.trim() === "" ||
        pendingRef.current ||
        mediaOpsRef.current > 0 ||
        conflictedRef.current
      ) {
        return;
      }
      const form = formRef.current;
      if (!form) return;
      const formData = new FormData(form);
      formData.set("intent", "save");
      startTransition(() => {
        formAction(formData);
      });
    },
    [formAction],
  );

  // The schedule dialog's confirm. Submits the same form as Save and Publish
  // (so whatever is typed gets saved first) with intent=schedule; the moment
  // is added here rather than as a form field so Save and autosave never
  // carry it.
  function submitSchedule(iso: string) {
    const form = formRef.current;
    if (!form || pendingRef.current || mediaOpsRef.current > 0 || conflictedRef.current) return;
    const formData = new FormData(form);
    formData.set("intent", "schedule");
    formData.set("scheduledAt", iso);
    setPendingIntent("schedule");
    startTransition(() => {
      formAction(formData);
    });
  }

  useEffect(() => {
    const interval = setInterval(() => submitSave({ requireDirty: true }), AUTOSAVE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [submitSave]);

  // A one-shot undo for the last photo-link insertion, deliberately NOT
  // built on the textarea's native undo stack (document.execCommand
  // insertText, tried first): Firefox doesn't reliably hand Ctrl+Z for a
  // plain <textarea> to the field's own edit history the way it does for
  // contentEditable, so that approach silently didn't work there. This
  // snapshot-based version works identically in every browser because it
  // doesn't depend on browser undo internals at all — cursor is where the
  // link was inserted, so undo can restore focus there too.
  const [pendingUndo, setPendingUndo] = useState<{
    value: string;
    cursor: number;
  } | null>(null);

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

  // Wraps the current selection as [caption](photo:N), or inserts a
  // placeholder caption at the cursor when nothing's selected — either
  // way it leaves the caption text selected afterward so typing over
  // it renames it in place.
  function insertPhotoLink(photoIndex: number) {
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
    const target = media[photoIndex];
    if (!target) return;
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
  }

  function remapLocal(oldIds: string[], newIds: string[]) {
    const el = textareaRef.current;
    const current = el?.value ?? bodyValue;
    const { body: remapped } = remapPhotoLinks(current, oldIds, newIds);
    if (remapped === current) return;

    flushSync(() => {
      setBodyValue(remapped);
      setPendingUndo(null);
    });
  }

  // The tab's own save and its own media change must never overlap, or the
  // revision this change is based on could be one the save is about to
  // replace and a false conflict would follow. Counting starts before the
  // wait so autosave and Save skip from the first moment.
  async function commitMediaChange(
    assumedOld: string[],
    run: () => Promise<MediaOrderChange | null>,
  ) {
    mediaOpsRef.current += 1;
    setMediaSyncing(true);
    try {
      await waitForSaveIdle();
      const change = await run();
      if (!change) return;
      // Adopt only when nothing else changed the item since this tab last
      // synced. Items other uploads appended since `assumedOld` was taken
      // don't renumber any link, so a longer stored order is fine.
      const sameStart = assumedOld.every((id, i) => change.previousOrder[i] === id);
      if (change.basedOn === revisionRef.current && sameStart) {
        setBaseline((prev) => ({
          ...prev,
          body: normalizeNewlines(change.body),
          revision: change.revision,
        }));
      } else {
        // Another device changed this item. The remapped local text stays on
        // screen; its next save would be refused anyway.
        setMediaConflict(true);
      }
    } finally {
      mediaOpsRef.current -= 1;
      if (mediaOpsRef.current === 0) setMediaSyncing(false);
    }
  }

  useImperativeHandle(ref, () => ({
    insertPhotoLink,
    linkedCaptions: (mediaNumber) =>
      linkedCaptions(textareaRef.current?.value ?? bodyValue, mediaNumber),
    remapLocal,
    commitMediaChange,
    syncState: () => ({
      revision: revisionRef.current,
      dirty: dirtyRef.current,
      // A media change in flight counts: the stored revision may be ahead of
      // the baseline until it's adopted, which isn't another device's save.
      pending: pendingRef.current || mediaOpsRef.current > 0,
    }),
  }));

  function loadLatest() {
    if (
      dirty &&
      !window.confirm(
        `Load the latest version? What you've typed on this device since it was last saved will be replaced.`,
      )
    ) {
      return;
    }
    onLoadLatest();
  }

  return (
    // Save and Publish are the same action, distinguished by which
    // button's name="intent" value gets included in the submitted
    // FormData — so they always submit the SAME title/body fields
    // (clicking Publish always saves whatever's currently typed) and
    // share one error/pending state. data-skip-unsaved-guard: submitting
    // this exact form is how "unsaved changes" get saved, not lost.
    <form ref={formRef} action={formAction} data-skip-unsaved-guard className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-subtle">Title</span>
        <input
          type="text"
          name="title"
          value={titleValue}
          onChange={(e) => setTitleValue(e.target.value)}
          required
          readOnly={loadingLatest}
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
      {/* The version this tab's text is based on; the server refuses the
          save if it no longer matches (015-edit-conflicts/plan.md §2). */}
      <input type="hidden" name="revision" value={baseline.revision} />
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold text-subtle">
            {kind === "gallery" ? "Description (Markdown)" : "Body (Markdown)"}
          </span>
          <div className="flex items-center gap-2">
            {kind === "post" && media.length > 0 && tab === "write" && (
              <button
                type="button"
                onClick={() => setLinkPickerOpen((open) => !open)}
                aria-expanded={linkPickerOpen}
                aria-label="Insert photo link"
                title="Insert photo link"
                className={cn(
                  "size-8 flex items-center justify-center rounded-lg transition-colors",
                  linkPickerOpen
                    ? "bg-brand text-white"
                    : "bg-brand-tint text-brand-dark hover:bg-brand-tint-hover",
                )}
              >
                <LinkIcon className="size-4" />
              </button>
            )}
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
        </div>
        {linkPickerOpen && (
          <div className="rounded-xl border-2 border-line p-3 flex flex-col gap-2">
            <p className="text-xs text-subtle">
              Tap a photo or video to link to it. Select text in the body first to use it as the
              link text.
            </p>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
              {media.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    insertPhotoLink(i);
                    setLinkPickerOpen(false);
                  }}
                  aria-label={`Link to ${item.type === "video" ? "video" : "photo"} ${i + 1}`}
                  className="relative aspect-square rounded-lg overflow-hidden border border-line"
                >
                  {item.type === "photo" ? (
                    <PostImage src={item.thumbUrl ?? item.blobUrl} sizes="80px" />
                  ) : (
                    <VideoStill youtubeId={item.youtubeId} seed={item.id} sizes="80px" />
                  )}
                  <span className="absolute top-0.5 left-0.5 flex items-center justify-center size-5 rounded-full bg-white/90 text-[11px] font-bold text-ink">
                    {i + 1}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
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
          readOnly={loadingLatest}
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
              <SanitizedMarkdown body={bodyValue} media={media} />
            )}
          </div>
        )}
      </div>
      {!isPublished ? (
        // Only meaningful pre-publish — the notification (or lack of one)
        // fires exactly once, atomically, the moment this post first
        // publishes (lib/content-lifecycle.ts's claimNotificationAndSend), so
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
        skipNotification && <input type="hidden" name="skipNotification" value="1" />
      )}
      {/* Fixed to the bottom of the screen (not the form's own box) so
          Save/Publish stay reachable while scrolling through the photos and
          location sections below. `main` reserves bottom padding for it.
          Falls back to normal flow while the on-screen keyboard is up (see
          useKeyboardLikelyOpen). */}
      <div
        className={cn(
          "z-20 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]",
          keyboardLikelyOpen ? "static -mx-4 md:-mx-6" : "fixed inset-x-0 bottom-0",
        )}
      >
        <div className="mx-auto max-w-lg md:max-w-3xl px-4 md:px-6 py-3 flex flex-col gap-2">
          {conflicted ? (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-lg bg-brand-tint px-3 py-2 text-sm text-ink"
            >
              <p>
                {state.conflict
                  ? state.error
                  : `This ${kind} was changed on another device. Copy anything you want to keep from here, then load the latest version.`}
              </p>
              <div>
                <Button
                  type="button"
                  size="sm"
                  disabled={loadingLatest}
                  onClick={loadLatest}
                >
                  {loadingLatest ? "Loading…" : "Load latest version"}
                </Button>
              </div>
            </div>
          ) : (
            <FormError message={state.error} />
          )}
          {scheduledAt && !isPublished && (
            <p className="text-sm font-semibold text-subtle">
              <ScheduledLabel scheduledAt={scheduledAt} />
            </p>
          )}
          <div className="flex items-center gap-2">
            {/* Distinct from the button labels (which only reflect a click
                on that specific button): this reflects the background
                autosave interval, so the author has some indication their
                typing is being captured even if they never touch Save. */}
            <span className="flex-1 min-w-0 truncate text-xs text-subtle font-semibold">
              {pending && pendingIntent === null
                ? "Saving…"
                : !dirty && titleValue.trim() !== ""
                  ? "All changes saved"
                  : ""}
            </span>
            {isPublished && (
              <span className="hidden sm:inline text-sm text-subtle font-semibold">
                Published {publishedAt && formatDate(publishedAt)}
              </span>
            )}
            {/* First submit button in the DOM on purpose: pressing Enter in
                the title field submits via the form's first one. */}
            <Button
              type="submit"
              name="intent"
              value="save"
              variant="ghost"
              size="sm"
              disabled={pending || conflicted || mediaSyncing}
              onClick={() => setPendingIntent("save")}
            >
              {pending && pendingIntent === "save" ? "Saving…" : "Save"}
            </Button>
            {!isPublished && (
              <div className={splitWrapperClass}>
                <button
                  type="submit"
                  name="intent"
                  value="publish"
                  className={splitMainClass}
                  disabled={pending || conflicted || mediaSyncing}
                  onClick={() => setPendingIntent("publish")}
                >
                  {pending && pendingIntent === "publish" ? "Publishing…" : "Publish"}
                </button>
                <ScheduleDialog
                  scheduledAt={scheduledAt}
                  disabled={pending || conflicted || mediaSyncing || titleValue.trim() === ""}
                  onSchedule={submitSchedule}
                  onCancelSchedule={() =>
                    startTransition(async () => {
                      await cancelSchedule();
                    })
                  }
                />
              </div>
            )}
            {isPublished && (
              <OverflowMenu label="More actions" openUp>
                <button
                  type="submit"
                  role="menuitem"
                  disabled={pending}
                  formAction={unpublish}
                  onClick={(e) => {
                    if (
                      !window.confirm(
                        `Move this ${kind} back to drafts? Readers won't be able to see it until you publish again. The email subscribers already got can't be recalled.`,
                      )
                    ) {
                      e.preventDefault();
                    }
                  }}
                  className="w-full text-left rounded-lg px-3 py-2 text-sm font-bold whitespace-nowrap text-ink hover:bg-hover disabled:opacity-50"
                >
                  Move to drafts
                </button>
              </OverflowMenu>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
