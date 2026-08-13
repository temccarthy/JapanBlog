"use client";

import { useEffect, useRef } from "react";

// Mounted only for a post whose title was still "" on page load (see the
// edit page) — deletes it once the author leaves without ever saving.
// pagehide covers a real page unload (tab close, refresh, typing a new
// URL); the effect's own cleanup covers Next's client-side navigation,
// where the page never actually unloads so pagehide doesn't fire.
export default function DraftCleanupWatcher({ postId }: { postId: string }) {
  // React Strict Mode (on by default, active under `next dev`) mounts,
  // cleans up, and remounts every effect once to prove it tolerates
  // being torn down and set back up — that synthetic cleanup fires this
  // same cleanup function a real unmount would. Deferring the actual
  // fetch by a tick and letting the very next setup cancel it turns that
  // false alarm into a no-op, while a genuine unmount (no matching
  // remount to cancel it) still lets it through.
  const pendingCleanupCall = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  useEffect(() => {
    if (pendingCleanupCall.current !== null) {
      clearTimeout(pendingCleanupCall.current);
      pendingCleanupCall.current = null;
    }

    const url = `/api/drafts/${postId}/cleanup`;

    function onPageHide() {
      navigator.sendBeacon(url);
    }
    window.addEventListener("pagehide", onPageHide);

    return () => {
      window.removeEventListener("pagehide", onPageHide);
      pendingCleanupCall.current = setTimeout(() => {
        fetch(url, { method: "POST", keepalive: true }).catch(() => {});
      }, 0);
    };
  }, [postId]);

  return null;
}
