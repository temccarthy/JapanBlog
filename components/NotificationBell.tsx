"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  fetchUnreadCommentThreads,
  markAllCommentsRead,
} from "@/lib/actions/comments";
import { BellIcon, CloseIcon } from "@/components/icons";
import type { UnreadThread } from "@/lib/notifications";
import { smoothScrollToCommentHash } from "@/lib/smooth-scroll";

export default function NotificationBell({
  threads: initialThreads,
}: {
  threads: UnreadThread[];
}) {
  const [open, setOpen] = useState(false);
  const [threads, setThreads] = useState(initialThreads);
  const pathname = usePathname();
  const router = useRouter();
  const [isMarkingAllRead, startTransition] = useTransition();

  // Picks up the server layout's own fresh data whenever it re-renders —
  // e.g. after markCommentsRead/markCommentUnread's router.refresh() calls
  // elsewhere on the page (UnreadCommentTracker, Comments.tsx). Same
  // "adjust state during render" pattern as the pathname tracking below,
  // not an effect — React's own lint rule flags a plain prop-to-state sync
  // effect as cascading-render-prone.
  const [lastInitialThreads, setLastInitialThreads] = useState(initialThreads);
  if (initialThreads !== lastInitialThreads) {
    setLastInitialThreads(initialThreads);
    setThreads(initialThreads);
  }

  // Next's shared layouts don't refetch on ordinary client-side
  // navigation — only the page segment does (confirmed against this
  // project's own Next docs, staleTimes.md). So a comment created in a
  // *different* browser session never reaches this bell through the
  // server layout alone: nothing in this session ever triggers a
  // revalidation. This refetches directly on every navigation instead,
  // independent of the layout's own render. Still not live while sitting
  // idle on one page with no navigation — polling was considered and
  // deliberately left out.
  // Guards against out-of-order responses: if a slow fetch from an earlier
  // pathname resolves after a faster one from a later pathname (realistic
  // under normal network jitter on rapid navigation), applying it last
  // would silently overwrite fresher state with stale data. Only the
  // response matching the most recently *started* request gets applied.
  const fetchSeqRef = useRef(0);
  useEffect(() => {
    const seq = ++fetchSeqRef.current;
    fetchUnreadCommentThreads()
      .then((result) => {
        if (fetchSeqRef.current === seq) setThreads(result);
      })
      .catch((error) => {
        console.error("Failed to refresh unread comments:", error);
      });
  }, [pathname]);

  // Same "adjust state during render" pattern as TopNav's own mobile menu —
  // closes the dropdown on any navigation the dropdown's own links didn't
  // already trigger a close for (e.g. clicking a different nav item while
  // the dropdown happens to be open).
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  // Already on that post: Next would jump straight to the hash (and the
  // page never remounts, so Comments' own scroll-on-mount doesn't run).
  // Turn Next's scroll off and animate there instead, same as arriving
  // from another page.
  function commentLinkProps(postId: string, commentId: string) {
    const samePage = pathname === `/posts/${postId}`;
    return {
      href: `/posts/${postId}#comment-${commentId}`,
      scroll: !samePage,
      onClick: () => {
        setOpen(false);
        if (samePage) smoothScrollToCommentHash(`#comment-${commentId}`);
      },
    };
  }

  const unreadCount = threads.reduce((sum, t) => sum + t.items.length, 0);

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={
          unreadCount > 0
            ? `${unreadCount} unread ${unreadCount === 1 ? "comment" : "comments"}`
            : "Notifications"
        }
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="relative p-2 -mr-2 rounded-lg text-subtle transition-colors hover:bg-hover hover:text-brand-dark"
      >
        <BellIcon className="size-5" />
        {unreadCount > 0 && (
          <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 flex items-center justify-center rounded-full bg-brand text-white text-[10px] font-bold leading-none">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] max-h-[70vh] overflow-y-auto rounded-xl border border-line bg-surface shadow-lg z-20">
          <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-line">
            <p className="font-bold text-sm">Unread comments</p>
            <div className="flex items-center gap-2 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={isMarkingAllRead}
                  onClick={() => {
                    startTransition(async () => {
                      await markAllCommentsRead();
                      // See UnreadCommentTracker's post-action refresh
                      // comment — revalidatePath alone doesn't reliably
                      // update the bell for the route it's actually
                      // rendered on.
                      router.refresh();
                    });
                  }}
                  className="text-xs font-bold text-brand hover:text-brand-dark transition-colors disabled:opacity-50"
                >
                  Mark all read
                </button>
              )}
              <button
                type="button"
                aria-label="Close"
                onClick={() => setOpen(false)}
                className="text-subtle hover:text-body transition-colors"
              >
                <CloseIcon className="size-4" />
              </button>
            </div>
          </div>

          {threads.length === 0 ? (
            <p className="px-4 py-6 text-sm text-subtle text-center">
              You&apos;re all caught up.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {threads.map((thread) => (
                <li key={`${thread.postId}-${thread.topLevelId}`} className="p-3">
                  <Link
                    {...commentLinkProps(thread.postId, thread.topLevelId)}
                    className="block text-xs font-bold text-subtle uppercase tracking-wide mb-1.5 hover:text-brand-dark truncate"
                  >
                    {thread.postTitle}
                  </Link>
                  <ul className="flex flex-col gap-2">
                    {thread.items.map((item) => (
                      <li key={item.id}>
                        <Link
                          {...commentLinkProps(thread.postId, item.id)}
                          className="block rounded-lg px-2 py-1.5 -mx-2 transition-colors hover:bg-hover"
                        >
                          <p className="text-sm font-bold truncate">
                            {item.authorName}
                          </p>
                          <p className="text-xs text-subtle line-clamp-2">
                            {item.body}
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
