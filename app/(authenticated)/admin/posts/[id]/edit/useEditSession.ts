"use client";

import {
  startTransition,
  useActionState,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { getContentRevision, saveOrPublishContent } from "@/lib/actions/content";
import type { SaveContentState } from "@/lib/content-kind";
import {
  editSessionReducer,
  initEditSession,
  isConflicted,
  isDirty,
  type EditSessionState,
} from "@/lib/edit-session";
import type { ParsedLocation } from "@/lib/location";
import type { LocationEvent } from "@/lib/location-list";
import type { MediaOrderChange } from "@/lib/media";
import type { MediaSync } from "@/lib/media-session";
import { linkedCaptions as linkedCaptionsIn } from "@/lib/photo-link";
import type { RecoverableDraft } from "@/lib/draft-backup";
import { useUnsavedChangesGuard } from "@/lib/useUnsavedChangesGuard";
import { useDraftBackup } from "./useDraftBackup";

const initialActionState: SaveContentState = {};

// Losing typed progress to a surprise redirect (mobile Safari can evict
// the (deliberately non-persistent, see lib/session.ts) session cookie
// under memory pressure while the tab's backgrounded, which sends the
// very next Save/Publish click straight to /login and unmounts this whole
// form) is worse than the cost of a periodic background save, so this
// polls for unsaved changes and saves them on the same interval
// regardless of whether the author happens to pause typing.
const AUTOSAVE_INTERVAL_MS = 10_000;

// A save or media change still unfinished after this long is taken to be stuck. After a new
// deploy Next.js forces a page load; if the author stays on the page instead,
// no save from it ever finishes.
const STALLED_AFTER_MS = 15_000;

export interface EditSession {
  state: EditSessionState;
  // The last save/publish result, for its error message.
  actionState: SaveContentState;
  dirty: boolean;
  conflicted: boolean;
  // A save/publish is in flight (one action, one transition, both buttons).
  pending: boolean;
  // A media change (reorder/remove) is being written; Save/Publish/Schedule
  // stay off meanwhile so this tab's own save can't race it.
  mediaSyncing: boolean;
  // A save or media change has been in flight too long to be trusted to finish.
  stalled: boolean;
  // Reloads the page, without the unsaved-changes warning: the writing is
  // kept on the device.
  reload: () => void;
  // Writing from an earlier visit that never reached the server, until the
  // author restores or discards it.
  recoverable: RecoverableDraft | null;
  restoreDraft: () => void;
  discardDraft: () => void;
  formRef: React.RefObject<HTMLFormElement | null>;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  formAction: (formData: FormData) => void;
  setTitle: (value: string) => void;
  setBody: (value: string) => void;
  sendLocation: (event: LocationEvent) => void;
  insertPhotoLinkEdit: (value: string, undo: { value: string; cursor: number }) => void;
  undoPhotoLink: () => void;
  submitSave: (opts: { requireDirty: boolean }) => void;
  // Returns whether a submission started.
  submitSchedule: (iso: string) => boolean;
  // The captions of the body's links to item N.
  linkedCaptions: (mediaNumber: number) => string[];
  // For the media session. commitMediaChange runs a reorder/remove
  // (`assumedOld` = the order the caller assumed) once no save is in flight,
  // with saving paused meanwhile, then adopts the stored body and revision as
  // the saved baseline, or flags a conflict when another device changed the
  // item since this tab last synced. Errors from `run` propagate to the
  // caller.
  mediaSync: MediaSync;
}

// All of the edit screen's state and the work around it: the pure reducer in
// lib/edit-session.ts, the save action, autosave, the freshness check and
// the wait-for-save used by media changes. The components render from this.
export function useEditSession({
  postId,
  title,
  body,
  locations,
  revision,
  uploading,
  onLoadLatest,
}: {
  postId: string;
  title: string;
  body: string;
  locations: ParsedLocation[];
  revision: number;
  // Photos are uploading (the media session's).
  uploading: boolean;
  // Asks EditPostSync to reload the latest version in place, once the server
  // has reached `latestRevision`.
  onLoadLatest: (latestRevision: number | null) => void;
}): EditSession {
  const [state, dispatch] = useReducer(
    editSessionReducer,
    { title, body, locations, revision },
    initEditSession,
  );
  const [actionState, formAction, pending] = useActionState(
    saveOrPublishContent.bind(null, postId),
    initialActionState,
  );

  // Folds each new save result into the session. React's documented "adjust
  // state during rendering" pattern, not an effect: an effect would leave one
  // render where `pending` is already false but the baseline is still the old
  // one, which waitForSaveIdle and the freshness check must never see.
  // Guarded by comparing against the previous result so it only fires when
  // the action result actually changes.
  const [lastSeenResult, setLastSeenResult] = useState(actionState);
  if (actionState !== lastSeenResult) {
    setLastSeenResult(actionState);
    dispatch({ type: "saveSettled", result: actionState });
  }

  const dirty = isDirty(state);
  const conflicted = isConflicted(state);
  const mediaSyncing = state.mediaOps > 0;

  const backup = useDraftBackup({
    postId,
    text: state.current,
    saved: state.baseline,
    dirty,
    restore: useCallback(
      (text) => dispatch({ type: "draftRestored", ...text }),
      [],
    ),
  });

  const [reloading, setReloading] = useState(false);
  useUnsavedChangesGuard(
    dirty && !reloading ? "unsaved" : uploading ? "uploading" : null,
    backup.forget,
  );
  function reload() {
    // With the text safely kept there is nothing to warn about. flushSync so
    // the warning is off before the page starts to go.
    if (backup.holdsCurrent()) flushSync(() => setReloading(true));
    window.location.reload();
  }

  const [stalled, setStalled] = useState(false);
  const busy = pending || mediaSyncing;
  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setStalled(true), STALLED_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setStalled(false);
    };
  }, [busy]);

  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // The one place long-lived callbacks (the autosave interval, the
  // visibility listener) read the latest values from: they're set up once
  // so they aren't torn down and recreated every keystroke, and reading
  // through a ref at fire time always sees what's current instead of what
  // it was on mount. Same pattern as LocationPicker.tsx's listRef.
  const latestRef = useRef({ state, pending, uploading });
  useEffect(() => {
    latestRef.current = { state, pending, uploading };
  });

  // Releases commitMediaChange calls waiting for an in-flight save. Declared
  // after the latestRef sync so a waiter reads the settled state.
  const idleWaitersRef = useRef<(() => void)[]>([]);
  useEffect(() => {
    if (pending || idleWaitersRef.current.length === 0) return;
    const waiters = idleWaitersRef.current;
    idleWaitersRef.current = [];
    for (const resolve of waiters) resolve();
  });
  // The media session outlives this one, and a media change can still be
  // waiting here, or come later, once this is gone. Nothing would ever tell
  // it the save had settled, and every later change queues behind it, so
  // stop waiting.
  const goneRef = useRef(false);
  useEffect(() => {
    goneRef.current = false;
    return () => {
      goneRef.current = true;
      for (const resolve of idleWaitersRef.current) resolve();
      idleWaitersRef.current = [];
    };
  }, []);

  // Media changes in flight, counted synchronously. latestRef only catches up
  // after a render, and a media change queued behind an upload starts from a
  // network callback, so for up to a frame latestRef can still say none are
  // running. An autosave in that gap would submit the locally renumbered body
  // against the old server order. The save guards check both: this ref is
  // ahead on the way in, the reducer's count is ahead on the way out (until
  // mediaOpSettled renders, the form still holds the pre-change revision).
  const mediaOpsInFlightRef = useRef(0);
  const mediaBusy = () =>
    mediaOpsInFlightRef.current > 0 || latestRef.current.state.mediaOps > 0;

  function waitForSaveIdle(): Promise<void> {
    if (!latestRef.current.pending || goneRef.current) return Promise.resolve();
    return new Promise((resolve) => idleWaitersRef.current.push(resolve));
  }

  // Submits the form as a plain Save. Skipped with no title (the server
  // rejects an empty one outright), while a save/publish or a media change
  // is in flight, or while conflicted, so a second submission never stacks
  // on top of one in progress.
  const submitSave = useCallback(
    ({ requireDirty }: { requireDirty: boolean }) => {
      const latest = latestRef.current;
      if (
        (requireDirty && !isDirty(latest.state)) ||
        latest.state.current.title.trim() === "" ||
        latest.pending ||
        mediaBusy() ||
        isConflicted(latest.state)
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
  function submitSchedule(iso: string): boolean {
    const latest = latestRef.current;
    const form = formRef.current;
    if (!form || latest.pending || mediaBusy() || isConflicted(latest.state)) {
      return false;
    }
    const formData = new FormData(form);
    formData.set("intent", "schedule");
    formData.set("scheduledAt", iso);
    startTransition(() => {
      formAction(formData);
    });
    return true;
  }

  useEffect(() => {
    const interval = setInterval(() => submitSave({ requireDirty: true }), AUTOSAVE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [submitSave]);

  // When the tab comes back into view, or its uploads finish, check whether another device saved
  // a newer version (015-edit-conflicts/plan.md §3). The decision itself is
  // the reducer's: clean → reloadTo (below), unsaved changes → the conflict
  // banner, never a silent replace.
  //
  // Not while photos are uploading: a reload would come back without them.
  // The check that runs once they finish decides then, so anything typed
  // during the wait gives the banner.
  const uploadedRef = useRef(false);
  useEffect(() => {
    if (uploading) {
      uploadedRef.current = true;
      return;
    }
    let checking = false;

    async function check() {
      if (document.visibilityState !== "visible" || checking) return;
      const before = latestRef.current;
      if (before.pending || mediaBusy()) return;

      checking = true;
      let latest: number | null;
      try {
        latest = await getContentRevision(postId);
      } catch {
        // Offline or the session lapsed; the save-time gate still holds.
        return;
      } finally {
        checking = false;
      }
      if (latest === null) return;

      // `pending` is re-read after the await: a save of this tab's own that
      // started or finished meanwhile would otherwise look like another
      // device's. The reducer compares against the baseline as it is now.
      // Uploads that started meanwhile bring their own check at the end.
      if (latestRef.current.uploading) return;
      dispatch({ type: "freshnessChecked", latest, pending: latestRef.current.pending });
    }

    if (uploadedRef.current) {
      uploadedRef.current = false;
      void check();
    }

    function onPageShow(e: PageTransitionEvent) {
      if (e.persisted) check();
    }

    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [postId, uploading]);

  const { reloadTo } = state;
  useEffect(() => {
    if (reloadTo === null) return;
    onLoadLatest(reloadTo);
    dispatch({ type: "reloadStarted" });
  }, [reloadTo, onLoadLatest]);

  const sendLocation = useCallback(
    (event: LocationEvent) => dispatch({ type: "location", event }),
    [],
  );

  // The tab's own save and its own media change must never overlap, or the
  // revision this change is based on could be one the save is about to
  // replace and a false conflict would follow. Counting starts before the
  // wait so autosave and Save skip from the first moment.
  async function commitMediaChange(
    assumedOld: string[],
    run: () => Promise<MediaOrderChange | null>,
  ) {
    mediaOpsInFlightRef.current += 1;
    dispatch({ type: "mediaOpStarted" });
    let change: MediaOrderChange | null = null;
    let ok = false;
    try {
      await waitForSaveIdle();
      change = await run();
      ok = true;
    } finally {
      mediaOpsInFlightRef.current -= 1;
      dispatch(ok ? { type: "mediaOpSettled", assumedOld, change } : { type: "mediaOpFailed" });
    }
  }

  return {
    state,
    actionState,
    dirty,
    conflicted,
    pending,
    mediaSyncing,
    stalled,
    reload,
    recoverable: backup.offer,
    restoreDraft: backup.restore,
    discardDraft: backup.discard,
    formRef,
    textareaRef,
    formAction,
    setTitle: (value) => dispatch({ type: "titleTyped", value }),
    setBody: (value) => dispatch({ type: "bodyTyped", value }),
    sendLocation,
    insertPhotoLinkEdit: (value, undo) => dispatch({ type: "photoLinkInserted", value, undo }),
    undoPhotoLink: () => dispatch({ type: "photoLinkUndone" }),
    submitSave,
    submitSchedule,
    linkedCaptions: (mediaNumber) =>
      linkedCaptionsIn(textareaRef.current?.value ?? state.current.body, mediaNumber),
    mediaSync: {
      // flushSync so the typed text is renumbered on screen before the
      // server call that follows.
      remapLocal: (oldIds, newIds) =>
        flushSync(() => dispatch({ type: "mediaRemappedLocally", oldIds, newIds })),
      commitMediaChange,
    },
  };
}
