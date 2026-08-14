"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { markCommentsRead } from "@/lib/actions/comments";

const DEBOUNCE_MS = 1000;
const INTERSECTION_THRESHOLD = 0.6;

// Mounted once per post page, author session only. Watches each currently-
// unread comment's DOM node (id="comment-{id}", set on every CommentRow —
// see components/Comments.tsx) and, once it's been visibly scrolled into
// view, batches it into a debounced markCommentsRead call rather than
// firing one request per comment per scroll tick (009-comment-
// notifications/plan.md §4).
export default function UnreadCommentTracker({
  unreadIds,
}: {
  unreadIds: string[];
}) {
  const pendingRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (unreadIds.length === 0) return;

    // Shared by the debounce timer and the effect's own cleanup below, so
    // anything already queued gets persisted no matter which one fires
    // first — see the cleanup's comment for why the latter matters.
    function flushPending() {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const ids = [...pendingRef.current];
      pendingRef.current.clear();
      if (ids.length > 0) {
        markCommentsRead(ids)
          // revalidatePath("/", "layout") (lib/actions/comments.ts) only
          // updates the current route's own UI immediately when that
          // route IS the revalidated path — the bell lives in a shared
          // layout rendered for a *different* route (this post page), so
          // without an explicit refresh it stays stale until whatever
          // route is next visited picks up the invalidation. This forces
          // that refresh now, on this same page, no extra navigation
          // needed.
          .then(() => router.refresh())
          .catch((error) => {
            console.error("Failed to mark comments read:", error);
          });
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        let sawNewEntry = false;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.id.replace(/^comment-/, "");
          pendingRef.current.add(id);
          observer.unobserve(entry.target);
          sawNewEntry = true;
        }
        if (!sawNewEntry) return;

        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(flushPending, DEBOUNCE_MS);
      },
      { threshold: INTERSECTION_THRESHOLD },
    );

    for (const id of unreadIds) {
      const el = document.getElementById(`comment-${id}`);
      if (el) observer.observe(el);
    }

    return () => {
      observer.disconnect();
      // `unreadIds` gets a new array identity on every Comments render
      // (Comments.tsx recomputes it inline from props/state, not memoized
      // pre-fix — now memoized, but still legitimately changes whenever
      // `comments` itself updates), which re-runs this effect — not just on
      // unmount. Without flushing here, a comment already scrolled into
      // view (queued in pendingRef, unobserved from the old observer) but
      // not yet past its debounce window would get silently dropped: the
      // new observer only re-fires for elements that cross the
      // intersection threshold *again*, so if the author doesn't scroll
      // back to it, it would stay unread forever despite having genuinely
      // been seen.
      flushPending();
    };
  }, [unreadIds, router]);

  return null;
}
