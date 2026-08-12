"use client";

import { useEffect } from "react";

const CONFIRM_MESSAGE = "You have unsaved changes. Leave without saving?";

// Warns before losing typed-but-unsaved content. Three exit paths, three
// mechanisms — none of them redundant:
//   - beforeunload: a real page unload (tab close, refresh, typed URL).
//   - a capturing click listener: Next's client-side <Link> navigation,
//     which never unloads the page, so beforeunload doesn't fire for it.
//   - a capturing submit listener: navigating away via a *different*
//     form on the page (Log out, Delete post) — not a click on an <a>,
//     so the click listener alone wouldn't catch it.
// Browser back/forward (popstate) isn't covered — modern browsers don't
// allow cancelling it, so there's no reliable way to intercept that one.
export function useUnsavedChangesGuard(
  dirty: boolean,
  ownFormRef: React.RefObject<HTMLFormElement | null>,
) {
  useEffect(() => {
    if (!dirty) return;

    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }

    function confirmOrBlock(e: Event) {
      if (e.target === ownFormRef.current) return;
      if (!window.confirm(CONFIRM_MESSAGE)) {
        e.preventDefault();
        e.stopPropagation();
      }
    }

    function onClick(e: MouseEvent) {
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
  }, [dirty, ownFormRef]);
}
