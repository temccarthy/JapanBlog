"use client";

import OverflowMenu from "@/components/OverflowMenu";
import { formatDate } from "@/lib/format-date";
import { Fragment, startTransition, useImperativeHandle, useState, type Ref } from "react";
import { flushSync } from "react-dom";
import { unpublishContent, cancelContentSchedule } from "@/lib/actions/content";
import { useKeyboardLikelyOpen } from "@/lib/useKeyboardLikelyOpen";
import Button from "@/components/Button";
import { splitWrapperClass, splitMainClass } from "@/components/splitButton";
import ScheduleDialog from "@/components/ScheduleDialog";
import ScheduledLabel from "@/components/ScheduledLabel";
import FormError from "@/components/FormError";
import SanitizedMarkdown, { type MarkdownMedia } from "@/lib/sanitize";
import { cn } from "@/lib/cn";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import { LinkIcon } from "@/components/icons";
import { toSubmit, unnamedCount } from "@/lib/location-list";
import type { EditSession } from "./useEditSession";

// Exposed to EditPostClient so MediaManager's per-item "insert link"
// button (which lives in a sibling component, not this one) can reach
// into the body textarea. The text-splicing and focus handling stay here,
// where the textarea is; the edit itself goes through the session.
export interface EditPostFormHandle {
  insertPhotoLink: (photoIndex: number) => void;
}

const fieldClass =
  "rounded-xl border-2 border-line px-4 py-3 w-full outline-none focus:border-brand";

export default function EditPostForm({
  ref,
  session,
  postId,
  kind = "post",
  title,
  publishedAt,
  scheduledAt,
  skipNotification,
  media,
  loadingLatest = false,
  onLoadLatest,
}: {
  ref?: Ref<EditPostFormHandle>;
  session: EditSession;
  postId: string;
  kind?: "post" | "gallery";
  // The title as loaded, only to autofocus the field on a fresh draft.
  title: string;
  publishedAt: Date | null;
  scheduledAt: Date | null;
  skipNotification: boolean;
  media: MarkdownMedia[];
  // A reload of the latest version is in flight; fields are read-only so
  // nothing typed in the meantime is lost when it lands.
  loadingLatest?: boolean;
  onLoadLatest: () => void;
}) {
  const isPublished = publishedAt !== null;
  const cancelSchedule = cancelContentSchedule.bind(null, postId);
  const unpublish = unpublishContent.bind(null, postId);
  const keyboardLikelyOpen = useKeyboardLikelyOpen();

  const {
    state: { current, baseline, undo, conflict, unsent, outOfDate },
    error,
    dirty,
    conflicted,
    pending,
    mediaSyncing,
    offline,
    stalled,
    recoverable,
    formRef,
    textareaRef,
    formAction,
  } = session;
  const titleValue = current.title;
  const bodyValue = current.body;
  const locations = current.locations;

  // pending is shared across both buttons (one action, one transition); this
  // tracks which one was clicked so only that button's label changes.
  const [pendingIntent, setPendingIntent] = useState<"save" | "publish" | "schedule" | null>(null);
  // Reset once it settles, so a later autosave doesn't light up the button
  // clicked before it.
  const [wasPending, setWasPending] = useState(pending);
  if (pending !== wasPending) {
    setWasPending(pending);
    if (!pending) setPendingIntent(null);
  }
  const cannotSubmit = pending || conflicted || mediaSyncing || offline || outOfDate;
  // Takes the place of the save status. Two lines on a phone, which still fit
  // beside the buttons, so the bar never changes height.
  const notice = offline
    ? conflicted
      ? "Offline."
      : titleValue.trim() === ""
        ? "Offline. Add a title so this can save."
        : "Offline. Will save when you're back online."
    : unsent && !conflicted && !outOfDate
      ? titleValue.trim() === ""
        ? "Couldn't save. Add a title to try again."
        : "Couldn't save. Trying again."
      : null;
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [linkPickerOpen, setLinkPickerOpen] = useState(false);

  function submitSchedule(iso: string) {
    if (session.submitSchedule(iso)) setPendingIntent("schedule");
  }

  // The photo-link undo is a one-shot snapshot, deliberately NOT built on
  // the textarea's native undo stack (document.execCommand insertText,
  // tried first): Firefox doesn't reliably hand Ctrl+Z for a plain
  // <textarea> to the field's own edit history the way it does for
  // contentEditable, so that approach silently didn't work there. The
  // snapshot (in the session) works identically in every browser because it
  // doesn't depend on browser undo internals at all — cursor is where the
  // link was inserted, so undo can restore focus there too.
  function undoLastPhotoLink() {
    if (!undo) return;
    const { cursor } = undo;
    flushSync(() => session.undoPhotoLink());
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

    flushSync(() => session.insertPhotoLinkEdit(newValue, { value: originalValue, cursor: start }));

    if (selected) {
      const cursor = start + textToInsert.length;
      el.setSelectionRange(cursor, cursor);
    } else {
      const captionStart = start + leadingSpace.length + 1; // past the opening "["
      el.setSelectionRange(captionStart, captionStart + caption.length);
    }
  }

  useImperativeHandle(ref, () => ({ insertPhotoLink }));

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
    <form
      ref={formRef}
      action={formAction}
      // Submitted by hand rather than through `action`, which React follows
      // with a form reset. After a save that failed, that would undo the
      // "Don't notify" box. Move to drafts has its own action.
      onSubmit={(e) => {
        const { submitter } = e.nativeEvent as SubmitEvent;
        if (submitter?.getAttribute("name") !== "intent") return;
        e.preventDefault();
        const formData = new FormData(e.currentTarget, submitter);
        startTransition(() => formAction(formData));
      }}
      data-skip-unsaved-guard
      className="flex flex-col gap-4"
    >
      {recoverable && (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-lg bg-brand-tint px-3 py-2 text-sm text-ink"
        >
          <p>
            This device has writing that was never saved. Restoring replaces the text below
            {recoverable.outdated && ", which was saved after that writing"}. Restore or discard
            it to carry on editing.
          </p>
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" onClick={session.restoreDraft}>
              Restore
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={session.discardDraft}>
              Discard
            </Button>
          </div>
        </div>
      )}
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-subtle">Title</span>
        <input
          type="text"
          name="title"
          value={titleValue}
          onChange={(e) => session.setTitle(e.target.value)}
          required
          readOnly={loadingLatest || !!recoverable}
          autoFocus={title === ""}
          className={fieldClass}
        />
      </label>
      {toSubmit(locations).map((loc) => (
        <Fragment key={loc.id}>
          <input type="hidden" name="locationId" value={loc.id} />
          <input type="hidden" name="latitude" value={loc.latitude} />
          <input type="hidden" name="longitude" value={loc.longitude} />
          <input type="hidden" name="locationLabel" value={loc.locationLabel} />
        </Fragment>
      ))}
      {/* Left out above (or sent as last saved), so only a count: Save goes
          ahead without them, Publish and Schedule don't. */}
      <input type="hidden" name="unnamedLocations" value={unnamedCount(locations)} />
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
                disabled={!!recoverable}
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
                  <span className="absolute top-0.5 left-0.5 flex items-center justify-center size-5 rounded-full bg-white/90 text-[0.6875rem] font-bold text-ink">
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
          // Typing also retires the photo-link undo (see the session's
          // bodyTyped): a later Ctrl+Z means "undo what I just typed".
          onChange={(e) => session.setBody(e.target.value)}
          onKeyDown={(e) => {
            const isUndoShortcut =
              (e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z";
            if (isUndoShortcut && undo) {
              e.preventDefault();
              undoLastPhotoLink();
            }
          }}
          rows={16}
          readOnly={loadingLatest || !!recoverable}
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
        {undo && (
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
          Hidden while the on-screen keyboard is up (see
          useKeyboardLikelyOpen): dropping it into the page instead put it
          mid-form and shifted everything below on every focus change.
          Autosave keeps running meanwhile, and a fixed bar takes no space,
          so hiding it moves nothing. */}
      <div
        className={cn(
          "z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]",
          "fixed inset-x-0 bottom-0",
          keyboardLikelyOpen && "hidden",
        )}
      >
        <div className="mx-auto max-w-lg md:max-w-3xl px-4 md:px-6 py-3 flex flex-col gap-2">
          {stalled && (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-lg bg-brand-tint px-3 py-2 text-sm text-ink"
            >
              <p>
                Saving has stopped responding. Reload, then choose Restore to get your title and
                text back. Other changes since the last save may need redoing.
              </p>
              <div>
                <Button type="button" size="sm" onClick={session.reload}>
                  Reload
                </Button>
              </div>
            </div>
          )}
          {conflicted ? (
            <div
              role="alert"
              className="flex flex-col gap-2 rounded-lg bg-brand-tint px-3 py-2 text-sm text-ink"
            >
              <p>
                {conflict?.kind === "refused"
                  ? conflict.message
                  : `This ${kind} was changed on another device. Copy anything you want to keep from here, then load the latest version.`}
              </p>
              <div>
                <Button
                  type="button"
                  size="sm"
                  disabled={loadingLatest || offline}
                  onClick={loadLatest}
                >
                  {loadingLatest ? "Loading…" : "Load latest version"}
                </Button>
              </div>
            </div>
          ) : (
            <FormError message={error} />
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
            <span
              role="status"
              className={cn(
                "flex-1 min-w-0 text-xs text-subtle font-semibold",
                notice ? "line-clamp-2 leading-tight" : "truncate",
              )}
            >
              {notice
                ? notice
                : pending && pendingIntent === null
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
              disabled={cannotSubmit}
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
                  disabled={cannotSubmit}
                  onClick={() => setPendingIntent("publish")}
                >
                  {pending && pendingIntent === "publish" ? "Publishing…" : "Publish"}
                </button>
                <ScheduleDialog
                  scheduledAt={scheduledAt}
                  disabled={cannotSubmit || titleValue.trim() === ""}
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
                  disabled={pending || offline}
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
