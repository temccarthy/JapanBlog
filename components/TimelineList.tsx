"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { loadMoreTimeline } from "@/lib/actions/timeline";
import { groupByMonth, type TimelineSort } from "@/lib/timeline";
import type { TimelineItem } from "@/lib/posts";
import PostCard from "@/components/PostCard";
import GalleryCard from "@/components/GalleryCard";
import EndSeal from "@/components/EndSeal";

// The home, search and galleries lists, loading more as the reader scrolls
// (specs/020-load-as-you-scroll/plan.md §3). The first batch is rendered on
// the server like any other markup; later batches come from the
// loadMoreTimeline Server Action, one at a time.

// Loading is the transition's isPending, not a status of its own.
type Status = "idle" | "failed" | "done";

type Props = {
  kind: "post" | "gallery";
  sort: TimelineSort;
  q: string | null;
  layout: "months" | "flat" | "gallery-grid";
  initialItems: TimelineItem[];
  initialHasMore: boolean;
  // The home page's lead post is item 0 of the first batch, rendered by the
  // server above the list; the list still counts it in its offset.
  skipFirst?: boolean;
  // What the 終 seal says, chosen by the page, which knows the view.
  endCaption: string;
};

// Load the next batch when the sentinel is this close to the viewport, so
// it's usually there before the reader reaches the bottom.
const PRELOAD_MARGIN = "800px 0px";
const RESTORE_KEY = "timeline-restore";
const MAX_RESTORE = 200; // the action's own limit cap

type SavedPlace = { key: string; count: number; scrollY: number };

// Back-navigation restore: the list remembers its place when a card is
// opened, and puts it back when the reader comes back with the browser's
// back button, not when they open the list afresh (a nav link to Home lands
// at the top). Telling the two apart needs the Navigation API: its
// "traverse" event fires before Next renders the page it goes back to,
// while popstate arrives only after the list has mounted. Where the API is
// missing, any return to the same view restores (plan.md §3), once. Module
// scope so it outlives the list's own unmount while the reader is on the
// post.
type NavigateEvent = Event & { navigationType: string; destination: { url: string } };
const navigationApi =
  typeof window === "undefined"
    ? undefined
    : (window as unknown as { navigation?: EventTarget }).navigation;
let traversedTo: string | null = null;
navigationApi?.addEventListener("navigate", (event) => {
  const { navigationType, destination } = event as NavigateEvent;
  // Next replaces the entry it lands on as part of going back, just before
  // the list mounts, so only a push (a new visit) clears it.
  if (navigationType === "traverse") traversedTo = destination.url;
  else if (navigationType === "push") traversedTo = null;
});

function readSavedPlace(key: string): SavedPlace | null {
  const cameBack = navigationApi ? traversedTo === window.location.href : true;
  traversedTo = null;
  if (!cameBack) return null;
  try {
    // One use only: a later back from somewhere the list didn't record (the
    // lead post, say) must not reuse it.
    const raw = sessionStorage.getItem(RESTORE_KEY);
    sessionStorage.removeItem(RESTORE_KEY);
    const saved = JSON.parse(raw ?? "null") as SavedPlace | null;
    return saved && saved.key === key && Number.isInteger(saved.count) ? saved : null;
  } catch {
    return null;
  }
}

function savePlace(place: SavedPlace) {
  try {
    sessionStorage.setItem(RESTORE_KEY, JSON.stringify(place));
  } catch {
    // No storage (private mode, blocked site data): back starts at the top.
  }
}

export default function TimelineList({
  kind,
  sort,
  q,
  layout,
  initialItems,
  initialHasMore,
  skipFirst = false,
  endCaption,
}: Props) {
  const [items, setItems] = useState(initialItems);
  const [status, setStatus] = useState<Status>(initialHasMore ? "idle" : "done");
  const [announcement, setAnnouncement] = useState("");

  // Read inside callbacks without re-creating them on every batch; every
  // change to `items` goes through appendBatch, which keeps this current.
  const itemsRef = useRef(initialItems);
  const inFlight = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const loadMoreButtonRef = useRef<HTMLButtonElement>(null);
  // After pressing "Load more" or "Try again", focus moves to the first new
  // card, so a keyboard reader carries on where the list grew.
  const focusAfterLoad = useRef<string | null>(null);

  const noun = kind === "gallery" ? "galleries" : "posts";
  const oneNoun = kind === "gallery" ? "gallery" : "post";
  const viewKey = `${kind}|${sort}|${q ?? ""}`;

  const appendBatch = useCallback(
    (batch: { items: TimelineItem[]; hasMore: boolean }) => {
      const seen = new Set(itemsRef.current.map((item) => item.id));
      // A post published mid-scroll shifts later rows by one, so a batch can
      // repeat the last item already shown; never show it twice.
      const fresh = batch.items.filter((item) => !seen.has(item.id));
      const next = [...itemsRef.current, ...fresh];
      itemsRef.current = next;
      setItems(next);
      setStatus(batch.hasMore ? "idle" : "done");
      const loaded = `Loaded ${fresh.length} more ${fresh.length === 1 ? oneNoun : noun}.`;
      setAnnouncement(batch.hasMore ? loaded : `${loaded} ${endCaption}`);
      return fresh;
    },
    [noun, oneNoun, endCaption],
  );

  // One batch at a time, in a transition as Next's docs call a Server
  // Action from an effect; isPending is the "Loading…" state. inFlight
  // guards the gap before React has marked the transition pending.
  const [isPending, startTransition] = useTransition();
  const runLoad = useCallback(
    (offset: number, limit: number | undefined, afterLoad: (fresh: TimelineItem[]) => void) => {
      if (inFlight.current) return;
      inFlight.current = true;
      startTransition(async () => {
        try {
          const batch = await loadMoreTimeline({ kind, sort, q, offset, limit });
          startTransition(() => afterLoad(appendBatch(batch)));
        } catch {
          startTransition(() => {
            setStatus("failed");
            setAnnouncement(`Couldn't load more ${noun}.`);
          });
        } finally {
          inFlight.current = false;
        }
      });
    },
    [kind, sort, q, noun, appendBatch],
  );

  const loadMore = useCallback(
    ({ fromButton = false }: { fromButton?: boolean } = {}) => {
      // Tabbing to the link scrolls it into view, which can start the load
      // before it's pressed; the link then gives way to "Loading…", so its
      // focus moves on to the new cards either way.
      const hadFocus = fromButton || document.activeElement === loadMoreButtonRef.current;
      runLoad(itemsRef.current.length, undefined, (fresh) => {
        if (hadFocus) focusAfterLoad.current = fresh[0]?.id ?? null;
      });
    },
    [runLoad],
  );

  // Back from a post: load what the reader had loaded, in one call, then
  // put the scroll position back once it has rendered.
  const restoreScroll = useRef<number | null>(null);
  useEffect(() => {
    const saved = readSavedPlace(viewKey);
    if (!saved) return;
    const missing = Math.min(saved.count - initialItems.length, MAX_RESTORE);
    if (missing <= 0 || !initialHasMore) {
      window.scrollTo(0, saved.scrollY);
      return;
    }
    runLoad(initialItems.length, missing, () => {
      restoreScroll.current = saved.scrollY;
    });
    // Runs once, on mount: the saved place belongs to this first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After a render: restore the scroll, or move keyboard focus to the first
  // card that just loaded.
  useEffect(() => {
    if (restoreScroll.current !== null) {
      window.scrollTo(0, restoreScroll.current);
      restoreScroll.current = null;
    }
    const focusId = focusAfterLoad.current;
    if (focusId) {
      focusAfterLoad.current = null;
      listRef.current
        ?.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(focusId)}"] a`)
        ?.focus();
    }
  }, [items]);

  // Load the next batch as the sentinel nears the viewport. Re-observed
  // each time the list goes back to idle, so a screen that's still near the
  // bottom after a batch (a tall screen, or a batch of duplicates) loads
  // again: IntersectionObserver reports the current state on observe().
  useEffect(() => {
    if (status !== "idle" || isPending) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMore();
      },
      { rootMargin: PRELOAD_MARGIN },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [status, isPending, items.length, loadMore]);

  // Opening a card remembers where the reader is, for the back button.
  const rememberPlace = (event: React.MouseEvent) => {
    if (!(event.target as Element).closest("a[href]")) return;
    savePlace({ key: viewKey, count: itemsRef.current.length, scrollY: window.scrollY });
  };

  const shown = useMemo(() => {
    const visible = skipFirst ? items.slice(1) : items;
    return visible.map((item) => ({
      ...item,
      publishedAt: new Date(item.publishedAt),
      pinnedAt: item.pinnedAt ? new Date(item.pinnedAt) : null,
    }));
  }, [items, skipFirst]);
  type Shown = (typeof shown)[number];

  const card = (item: Shown) =>
    kind === "gallery" ? (
      <GalleryCard
        gallery={item}
        media={item.media ?? undefined}
        mediaCount={item.mediaCount}
        query={q}
      />
    ) : (
      <PostCard
        post={item}
        media={item.media ?? undefined}
        placeLabel={item.placeLabel ?? undefined}
        query={q}
      />
    );

  const listItems = (list: Shown[]) =>
    list.map((item) => (
      <li key={item.id} data-item-id={item.id}>
        {card(item)}
      </li>
    ));

  return (
    <div ref={listRef} onClickCapture={rememberPlace}>
      {layout === "months" ? (
        // Same markup the month list had before it loaded as you scroll, so
        // nothing shifts. Grouped over everything loaded, so a month that
        // spans two batches gets one heading.
        groupByMonth(shown).map((group) => (
          <section key={group.key} aria-labelledby={`month-${group.key}`} className="mb-8">
            <h3 id={`month-${group.key}`} className="text-lg text-subtle mb-3">
              {group.label}
            </h3>
            <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">{listItems(group.items)}</ul>
          </section>
        ))
      ) : layout === "flat" ? (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">{listItems(shown)}</ul>
      ) : (
        <ul className="grid grid-cols-2 md:grid-cols-3 gap-3">{listItems(shown)}</ul>
      )}

      <div ref={sentinelRef} />

      {status === "idle" && !isPending && (
        <p className="mt-8 text-center">
          <button
            ref={loadMoreButtonRef}
            type="button"
            onClick={() => loadMore({ fromButton: true })}
            className="text-sm font-semibold text-brand hover:underline"
          >
            Load more {noun}
          </button>
        </p>
      )}
      {isPending && <p className="mt-8 text-center text-sm text-subtle">Loading…</p>}
      {status === "failed" && !isPending && (
        <p className="mt-8 text-center text-sm text-subtle">
          Couldn&rsquo;t load more {noun}.{" "}
          <button
            type="button"
            onClick={() => loadMore({ fromButton: true })}
            className="font-semibold text-brand hover:underline"
          >
            Try again
          </button>
        </p>
      )}
      {status === "done" && items.length > 0 && <EndSeal caption={endCaption} />}

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
