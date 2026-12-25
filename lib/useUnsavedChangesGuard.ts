"use client";

import { useEffect } from "react";

export type LeaveReason = "unsaved" | "uploading" | "offline";

const CONFIRM_MESSAGES: Record<LeaveReason, string> = {
  unsaved: "You have unsaved changes. Leave without saving?",
  uploading: "Photos are still uploading. Leave anyway?",
  offline:
    "You're offline, so you can't come back to this page until you have a connection. Leave anyway?",
};

// Elements matching this are exempt from the generic warning below —
// either because they're the save form itself (submitting it is exactly
// how the "unsaved changes" stop being unsaved) or because they trigger
// something more specific that shows its own, differently-worded confirm
// (e.g. deleting the post entirely).
const SKIP_SELECTOR = "[data-skip-unsaved-guard]";

// Warns before losing typed-but-unsaved content, running uploads or (offline)
// the page itself, whichever `reason` says; null means there's nothing to lose. Three exit paths, three
// mechanisms — none of them redundant:
//   - beforeunload: a real page unload (tab close, refresh, typed URL).
//   - a capturing click listener: Next's client-side <Link> navigation,
//     which never unloads the page, so beforeunload doesn't fire for it.
//   - a capturing submit listener: navigating away via a *different*
//     form on the page (Log out) — not a click on an <a>, so the click
//     listener alone wouldn't catch it.
// Browser back/forward (popstate) isn't covered — modern browsers don't
// allow cancelling it, so there's no reliable way to intercept that one.
// onLeave runs when the author confirms leaving from inside the site.
export function useUnsavedChangesGuard(
  reason: LeaveReason | null,
  onLeave?: () => void,
) {
  useEffect(() => {
    if (!reason) return;
    const message = CONFIRM_MESSAGES[reason];

    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }

    function confirmOrBlock(e: Event) {
      if ((e.target as HTMLElement)?.closest(SKIP_SELECTOR)) return;
      if (window.confirm(message)) {
        onLeave?.();
      } else {
        e.preventDefault();
        e.stopPropagation();
      }
    }

    function onClick(e: MouseEvent) {
      // A modifier click (cmd/ctrl/shift-click) or a non-primary button
      // opens the link in a new tab/window instead of navigating away from
      // this one — nothing here is actually being left, so it shouldn't
      // prompt, and treating it as a normal navigation would block the new
      // tab from opening at all if the reader declined.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const anchor = (e.target as HTMLElement)?.closest("a");
      if (!anchor || anchor.target === "_blank") return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      confirmOrBlock(e);
    }

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", confirmOrBlock, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", confirmOrBlock, true);
    };
  }, [reason, onLeave]);
}
