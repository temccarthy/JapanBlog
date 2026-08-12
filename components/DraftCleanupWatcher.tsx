"use client";

import { useEffect } from "react";

// Mounted only for a post whose title was still "" on page load (see the
// edit page) — deletes it once the author leaves without ever saving.
// pagehide covers a real page unload (tab close, refresh, typing a new
// URL); the effect's own cleanup covers Next's client-side navigation,
// where the page never actually unloads so pagehide doesn't fire.
export default function DraftCleanupWatcher({ postId }: { postId: string }) {
  useEffect(() => {
    const url = `/api/drafts/${postId}/cleanup`;

    function onPageHide() {
      navigator.sendBeacon(url);
    }
    window.addEventListener("pagehide", onPageHide);

    return () => {
      window.removeEventListener("pagehide", onPageHide);
      fetch(url, { method: "POST", keepalive: true }).catch(() => {});
    };
  }, [postId]);

  return null;
}
