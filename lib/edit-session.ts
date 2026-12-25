// The edit screen's saved-vs-typed state, as a pure reducer (no React, no
// DOM): what the author has typed, the last saved baseline, the conflict
// state, the photo-link undo snapshot and how many media changes are in
// flight (017-architecture-deepening/plan.md Part D). The hook in
// app/(authenticated)/admin/posts/[id]/edit/useEditSession.ts is the React
// glue around it.

import type { SaveContentState } from "@/lib/content-kind";
import type { ParsedLocation } from "@/lib/location";
import {
  initLocationList,
  locationListReducer,
  type LocationEvent,
  type LocationList,
} from "@/lib/location-list";
import type { MediaOrderChange } from "@/lib/media";
import { remapPhotoLinks } from "@/lib/photo-link";

export interface EditSessionState {
  current: { title: string; body: string; locations: LocationList };
  baseline: { title: string; body: string; locations: ParsedLocation[]; revision: number };
  // "refused": a save was refused because the row changed since this tab
  // loaded it. "newer": another device saved (freshness check) or changed
  // the media. Either way saving stays off until the tab loads the latest.
  conflict: null | { kind: "refused"; message: string } | { kind: "newer" };
  // One-shot undo for the last photo-link insertion.
  undo: { value: string; cursor: number } | null;
  // Media changes (reorder/remove) in flight.
  mediaOps: number;
  // The freshness check decided to reload in place, up to this revision.
  reloadTo: number | null;
  // The last save got no reply (026-offline-editing). It may or may not have
  // been stored; the hook keeps it and sends it again.
  unsent: boolean;
  // The site was redeployed and no save from this page can succeed any more.
  outOfDate: boolean;
}

export type EditSessionEvent =
  | { type: "titleTyped"; value: string }
  | { type: "bodyTyped"; value: string } // clears undo
  | { type: "photoLinkInserted"; value: string; undo: { value: string; cursor: number } }
  | { type: "photoLinkUndone" }
  | { type: "draftRestored"; title: string; body: string } // clears undo
  | { type: "location"; event: LocationEvent }
  | { type: "saveSettled"; result: SaveContentState }
  | { type: "mediaRemappedLocally"; oldIds: string[]; newIds: string[] } // clears undo if body changed
  | { type: "mediaOpStarted" }
  | { type: "mediaOpSettled"; assumedOld: string[]; change: MediaOrderChange | null }
  | { type: "mediaOpFailed" }
  | { type: "freshnessChecked"; latest: number; pending: boolean }
  | { type: "reloadStarted" };

// A <textarea>'s value (and what a real form submission serializes it as)
// is always LF-only — the HTML spec normalizes CRLF/CR out of it. Doing
// the same here keeps the client-side "unsaved changes" comparison from
// permanently disagreeing with what the server actually saves whenever a
// post's body happens to contain CR characters (e.g. pasted from an
// external, Windows-style editor): without this, that first Save would
// leave the body holding the original CRLF text forever, permanently
// mismatching the server's LF-only baseline even though nothing was lost.
export function normalizeNewlines(value: string) {
  return value.replace(/\r\n?/g, "\n");
}

export function initEditSession(init: {
  title: string;
  body: string;
  locations: ParsedLocation[];
  revision: number;
}): EditSessionState {
  const { title, locations, revision } = init;
  const body = normalizeNewlines(init.body);
  return {
    current: { title, body, locations: initLocationList(locations) },
    baseline: { title, body, locations, revision },
    conflict: null,
    undo: null,
    mediaOps: 0,
    reloadTo: null,
    unsent: false,
    outOfDate: false,
  };
}

// .trim() on the title side only: the server trims title before saving
// (never body), so comparing the raw input against a trimmed baseline
// would otherwise flag "unsaved changes" from incidental whitespace
// alone, right after a save that just succeeded.
//
// Locations are deliberately not part of this: a location-only change does
// not trigger autosave, the leave-page warning or flip "All changes saved"
// (017-architecture-deepening/spec.md section 9, item 2). Counting them
// would be a one-line change here.
export function isDirty(state: EditSessionState): boolean {
  return (
    state.current.title.trim() !== state.baseline.title ||
    state.current.body !== state.baseline.body
  );
}

// Compared against the last saved locations (not what this mount loaded), so
// a pin moved and then saved no longer counts. Goes by what's on screen, not
// what a save would send, so an unnamed location counts. Labels trimmed: the
// server trims them before saving.
export function hasUnsavedLocations(state: EditSessionState): boolean {
  const a = state.current.locations.entries;
  const b = state.baseline.locations;
  if (a.length !== b.length) return true;
  return a.some(
    (loc, i) =>
      loc.latitude !== b[i].latitude ||
      loc.longitude !== b[i].longitude ||
      loc.label.trim() !== b[i].locationLabel.trim(),
  );
}

export function isConflicted(state: EditSessionState): boolean {
  return state.conflict !== null;
}

// A refused save's message is the more specific one, so it isn't downgraded.
function withNewerConflict(state: EditSessionState): EditSessionState {
  if (state.conflict) return state;
  return { ...state, conflict: { kind: "newer" } };
}

export function editSessionReducer(
  state: EditSessionState,
  event: EditSessionEvent,
): EditSessionState {
  switch (event.type) {
    case "titleTyped":
      return { ...state, current: { ...state.current, title: event.value } };

    case "bodyTyped":
      // Any further real typing retires the photo-link undo — a later
      // Ctrl+Z should mean "undo what I just typed" (ordinary browser/native
      // behavior for genuine keystrokes), not "re-remove that old link."
      return { ...state, current: { ...state.current, body: event.value }, undo: null };

    case "photoLinkInserted":
      return {
        ...state,
        current: { ...state.current, body: event.value },
        undo: event.undo,
      };

    case "photoLinkUndone":
      if (!state.undo) return state;
      return {
        ...state,
        current: { ...state.current, body: state.undo.value },
        undo: null,
      };

    case "draftRestored":
      return {
        ...state,
        current: { ...state.current, title: event.title, body: normalizeNewlines(event.body) },
        undo: null,
      };

    case "location":
      return {
        ...state,
        current: {
          ...state.current,
          locations: locationListReducer(state.current.locations, event.event),
        },
      };

    case "saveSettled": {
      const { result } = event;
      // A refused save leaves the tab conflicted until it remounts on the
      // latest version: saving is disabled meanwhile, so nothing replaces it.
      if (result.conflict === true) {
        return {
          ...state,
          conflict: { kind: "refused", message: result.error ?? "" },
          unsent: false,
        };
      }
      const settled: EditSessionState = {
        ...state,
        unsent: result.unreachable === true,
        outOfDate: state.outOfDate || result.outOfDate === true,
      };
      // The last-saved baseline, sourced from the action's own result — but
      // only advanced forward when a submission actually wrote something
      // (savedTitle is only ever set on success). A later submission that
      // *fails* (e.g. blanking the title) still returns a fresh result with
      // no savedTitle/savedBody — falling back to the original page-load
      // values in that case, instead of holding onto the last real
      // baseline, would silently forget an earlier successful save and could
      // produce a wrong dirty reading afterward.
      if (result.savedTitle === undefined) return settled;
      const { savedLocations, savedLocationIds } = result;
      return {
        ...settled,
        current:
          savedLocations && savedLocationIds
            ? {
                ...state.current,
                locations: locationListReducer(state.current.locations, {
                  type: "saved",
                  ids: savedLocationIds,
                  locations: savedLocations,
                }),
              }
            : state.current,
        baseline: {
          title: result.savedTitle,
          body: normalizeNewlines(result.savedBody ?? ""),
          revision: result.savedRevision ?? state.baseline.revision,
          locations: savedLocations ?? state.baseline.locations,
        },
        conflict: state.conflict?.kind === "refused" ? null : state.conflict,
      };
    }

    case "mediaRemappedLocally": {
      const { body: remapped } = remapPhotoLinks(
        state.current.body,
        event.oldIds,
        event.newIds,
      );
      if (remapped === state.current.body) return state;
      return { ...state, current: { ...state.current, body: remapped }, undo: null };
    }

    case "mediaOpStarted":
      return { ...state, mediaOps: state.mediaOps + 1 };

    case "mediaOpFailed":
      return { ...state, mediaOps: Math.max(0, state.mediaOps - 1) };

    case "mediaOpSettled": {
      const next = { ...state, mediaOps: Math.max(0, state.mediaOps - 1) };
      const { change, assumedOld } = event;
      if (!change) return next;
      // Adopt only when nothing else changed the item since this tab last
      // synced. Items other uploads appended since `assumedOld` was taken
      // don't renumber any link, so a longer stored order is fine.
      const sameStart = assumedOld.every((id, i) => change.previousOrder[i] === id);
      if (change.basedOn === state.baseline.revision && sameStart) {
        return {
          ...next,
          baseline: {
            ...next.baseline,
            body: normalizeNewlines(change.body),
            revision: change.revision,
          },
        };
      }
      // Another device changed this item. The remapped local text stays on
      // screen; its next save would be refused anyway.
      return withNewerConflict(next);
    }

    case "freshnessChecked": {
      // A save or media change of this tab's own in flight (or just
      // finished) would otherwise look like another device's. So would one
      // that was stored but whose reply was lost.
      if (event.pending || state.mediaOps > 0 || state.unsent) return state;
      if (event.latest <= state.baseline.revision) return state;
      // Unsaved changes: the conflict banner, never a silent replace.
      if (isDirty(state) || hasUnsavedLocations(state)) return withNewerConflict(state);
      return { ...state, reloadTo: event.latest };
    }

    case "reloadStarted":
      return state.reloadTo === null ? state : { ...state, reloadTo: null };
  }
}
