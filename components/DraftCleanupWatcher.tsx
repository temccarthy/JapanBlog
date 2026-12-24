"use client";

import { useEffect, useRef } from "react";
import { hasDraftBackup } from "@/lib/draft-backup";
import { isPostBusy, whenPostIdle } from "@/lib/media-session";

// Mounted only for a post whose title was still "" on page load (see
// EditPostSync) — deletes it once the author leaves without ever saving.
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

    // Uploads still running for this draft mean it may be about to get its
    // first photo. They can be from an earlier visit to this page, so ask
    // about the post, not this visit. A page going into the back/forward
    // cache (`persisted`) can come back and finish them, so it's left alone;
    // a real unload kills them, so cleanup goes ahead and the server's own
    // check keeps the draft if any photo had saved.
    // Writing kept on this device (a title-less draft can't be saved) needs
    // its post to come back to.
    function onPageHide(event: PageTransitionEvent) {
      if (hasDraftBackup(postId)) return;
      if (event.persisted && isPostBusy(postId)) return;
      navigator.sendBeacon(url);
    }
    window.addEventListener("pagehide", onPageHide);

    return () => {
      window.removeEventListener("pagehide", onPageHide);
      pendingCleanupCall.current = setTimeout(() => {
        // Client-side navigation doesn't stop uploads already running: their
        // promises outlive the editor, and a big batch can take minutes to
        // save its first photo. Deleting the draft meanwhile would leave
        // every one of them with no post to save to. So wait for them to
        // settle first: any that saves makes the draft non-empty and the
        // server keeps it.
        void whenPostIdle(postId).then(() => {
          if (hasDraftBackup(postId)) return;
          return fetch(url, { method: "POST", keepalive: true }).catch(() => {});
        });
      }, 0);
    };
  }, [postId]);

  return null;
}
