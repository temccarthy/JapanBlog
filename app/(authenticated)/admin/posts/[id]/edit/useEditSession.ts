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
  hasUnsavedLocations,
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
import { createSaveSender } from "./save-sender";
import { useConnection } from "./useConnection";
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

// What autosave saves. A change to places alone waits for the Save button.
const needsAutosave = (state: EditSessionState) => isDirty(state) || state.unsent;

export interface EditSession {
  state: EditSessionState;
  // Why the last save, publish or schedule didn't happen, if it didn't.
  error: string | undefined;
  dirty: boolean;
  conflicted: boolean;
  // A save/publish is in flight (one action, one transition, both buttons).
  pending: boolean;
  // A media change (reorder/remove) is being written; Save/Publish/Schedule
  // stay off meanwhile so this tab's own save can't race it.
  mediaSyncing: boolean;
  // The site can't be reached. What needs it is turned off, and what's typed
  // is saved once it's back.
  offline: boolean;
  // Finds out whether the site can be reached, going offline if not.
  checkConnection: () => Promise<boolean>;
  // Saves from this page can't be trusted to finish: one has been in flight
  // too long, or the site was redeployed. Never while offline, when a reload
  // would lose the editor.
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
  publishedAt,
  scheduledAt,
  uploading,
  onLoadLatest,
}: {
  postId: string;
  title: string;
  body: string;
  locations: ParsedLocation[];
  revision: number;
  publishedAt: Date | null;
  scheduledAt: Date | null;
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
  const [send] = useState(() =>
    createSaveSender((formData) => saveOrPublishContent(postId, {}, formData)),
  );
  const [actionState, formAction, pending] = useActionState(
    (_previous: SaveContentState, formData: FormData) => send(formData),
    initialActionState,
  );
  const { offline, check: checkConnection } = useConnection();

  // Folds each new save result into the session. React's documented "adjust
  // state during rendering" pattern, not an effect: an effect would leave one
  // render where `pending` is already false but the baseline is still the old
  // one, which waitForSaveIdle and the freshness check must never see.
  // Guarded by comparing against the previous result so it only fires when
  // the action result actually changes.
  const [lastSeenResult, setLastSeenResult] = useState(actionState);
  // A Publish or Schedule that got no reply. Kept apart from the result,
  // which the autosaves that follow replace, until the author tries again or
  // it turns out to have gone through.
  const [lostRequest, setLostRequest] = useState<{ message: string; status: string } | null>(null);
  const publishStatus = `${publishedAt?.getTime()}/${scheduledAt?.getTime()}`;
  if (actionState !== lastSeenResult) {
    setLastSeenResult(actionState);
    dispatch({ type: "saveSettled", result: actionState });
    if (actionState.error) {
      setLostRequest(
        actionState.unreachable ? { message: actionState.error, status: publishStatus } : null,
      );
    }
  }
  const error =
    (actionState.unreachable ? undefined : actionState.error) ??
    (lostRequest?.status === publishStatus ? lostRequest.message : undefined);

  // Tells a lost connection from a site that has a problem.
  useEffect(() => {
    if (actionState.unreachable) void checkConnection();
  }, [actionState, checkConnection]);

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
    offline ? "offline" : dirty && !reloading ? "unsaved" : uploading ? "uploading" : null,
    // Leaving while offline isn't giving the writing up.
    offline ? undefined : backup.forget,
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
    if (!busy || offline) return;
    let over = false;
    // Some networks swallow requests instead of failing them, and then the
    // editor is offline, not stuck.
    const timer = setTimeout(async () => {
      if ((await checkConnection()) && !over) setStalled(true);
    }, STALLED_AFTER_MS);
    return () => {
      over = true;
      clearTimeout(timer);
      setStalled(false);
    };
  }, [busy, offline, checkConnection]);

  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // The one place long-lived callbacks (the autosave interval, the
  // visibility listener) read the latest values from: they're set up once
  // so they aren't torn down and recreated every keystroke, and reading
  // through a ref at fire time always sees what's current instead of what
  // it was on mount. Same pattern as LocationPicker.tsx's listRef.
  const latestRef = useRef({ state, pending, uploading, offline });
  useEffect(() => {
    latestRef.current = { state, pending, uploading, offline };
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

  // Whether anything can be submitted now: not while a save/publish or a media
  // change is in flight, so a second submission never stacks on top of one in
  // progress, and not while conflicted, offline or out of date.
  const canSubmit = useCallback(() => {
    const { state, pending, offline } = latestRef.current;
    return !pending && !offline && !mediaBusy() && !isConflicted(state) && !state.outOfDate;
  }, []);

  // Submits the form as a plain Save, if `needed` says there's something to
  // save. Skipped with no title: the server rejects an empty one outright.
  // Returns whether a submission started.
  const submitSave = useCallback(
    (needed: (state: EditSessionState) => boolean): boolean => {
      const { state } = latestRef.current;
      const form = formRef.current;
      if (!form || !canSubmit() || !needed(state) || state.current.title.trim() === "") {
        return false;
      }
      const formData = new FormData(form);
      formData.set("intent", "save");
      startTransition(() => {
        formAction(formData);
      });
      return true;
    },
    [formAction, canSubmit],
  );

  // The schedule dialog's confirm. Submits the same form as Save and Publish
  // (so whatever is typed gets saved first) with intent=schedule; the moment
  // is added here rather than as a form field so Save and autosave never
  // carry it.
  function submitSchedule(iso: string): boolean {
    const form = formRef.current;
    if (!form || !canSubmit()) return false;
    const formData = new FormData(form);
    formData.set("intent", "schedule");
    formData.set("scheduledAt", iso);
    startTransition(() => {
      formAction(formData);
    });
    return true;
  }

  useEffect(() => {
    const interval = setInterval(() => submitSave(needsAutosave), AUTOSAVE_INTERVAL_MS);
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
  const checkFreshnessRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (uploading) {
      uploadedRef.current = true;
      checkFreshnessRef.current = () => {};
      return;
    }
    let checking = false;

    async function check() {
      if (document.visibilityState !== "visible" || checking) return;
      const before = latestRef.current;
      // Offline, it would only hold up the save that comes first once back,
      // and coming back brings its own check.
      if (before.pending || before.offline || mediaBusy()) return;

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

    checkFreshnessRef.current = check;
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

  // Back online: save everything at once, places too, which autosave leaves
  // alone. With nothing to save, look for another device's changes instead. A
  // save still in flight from before, or a media change, is waited for.
  const wasOfflineRef = useRef(false);
  useEffect(() => {
    if (offline) {
      wasOfflineRef.current = true;
      return;
    }
    if (!wasOfflineRef.current || busy) return;
    wasOfflineRef.current = false;
    const saving = submitSave((state) => needsAutosave(state) || hasUnsavedLocations(state));
    if (!saving) checkFreshnessRef.current();
  }, [offline, busy, submitSave]);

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
      // A save that may have been stored has to be settled first, or the
      // revision this change finds would look like another device's.
      if (latestRef.current.state.unsent) {
        throw new Error("Couldn't reach the site. Try again once your writing is saved.");
      }
      change = await run();
      ok = true;
    } finally {
      mediaOpsInFlightRef.current -= 1;
      dispatch(ok ? { type: "mediaOpSettled", assumedOld, change } : { type: "mediaOpFailed" });
    }
  }

  return {
    state,
    error,
    dirty,
    conflicted,
    pending,
    mediaSyncing,
    offline,
    checkConnection,
    stalled: !offline && (stalled || state.outOfDate),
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
