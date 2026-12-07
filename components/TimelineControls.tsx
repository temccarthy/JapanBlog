"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";
import { SearchIcon, SortIcon } from "@/components/icons";

const SORT_LABELS = { new: "Newest", old: "Oldest" } as const;

const SEARCH_DEBOUNCE_MS = 300;

// Sort + search for the timeline, both URL-driven (?sort=&q=) so a given
// view is shareable via link — see specs/007-timeline-browsing/plan.md §1.
// The only client-side interactivity this feature needs.
export default function TimelineControls({
  sort,
  q,
  placeholder = "Search posts…",
}: {
  sort: "new" | "old";
  q: string | null;
  placeholder?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Search/sort re-query the server (new URL -> new RSC payload), which can
  // take a beat — without this, clicking "Oldest" or typing a search term
  // gives no feedback until the new results just appear, reading as a
  // dead click in the meantime.
  const [isPending, startTransition] = useTransition();

  // Local echo of the input so typing feels instant even though the URL
  // (and the re-query it triggers) only updates after the debounce below.
  const [searchInput, setSearchInput] = useState(q ?? "");

  // Resyncs the input when `q` changes from outside typing (e.g. browser
  // back/forward, or a bookmarked link). Adjusting state during render off
  // a changed prop — via state, not a ref — is the documented React
  // pattern for this; doing it in an effect would cause an extra render.
  const [prevQ, setPrevQ] = useState(q);
  if (q !== prevQ) {
    setPrevQ(q);
    setSearchInput(q ?? "");
  }

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  // Mobile-only sort dropdown — the sm:+ pill toggle (below) takes too much
  // horizontal space to sit next to the search bar on a phone screen, so
  // it collapses into an icon button + menu there instead. Closes on an
  // outside click or Escape.
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isSortMenuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (sortMenuRef.current && !sortMenuRef.current.contains(event.target as Node)) {
        setIsSortMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsSortMenuOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSortMenuOpen]);

  function pushParams(next: { sort?: "new" | "old"; q?: string | null }) {
    const params = new URLSearchParams(searchParams.toString());

    const nextSort = next.sort ?? sort;
    if (nextSort === "new") {
      params.delete("sort");
    } else {
      params.set("sort", nextSort);
    }

    const nextQ = next.q === undefined ? (q ?? "") : (next.q ?? "");
    if (nextQ.trim().length === 0) {
      params.delete("q");
    } else {
      params.set("q", nextQ);
    }

    // Changing sort/search while sitting on a later page would otherwise
    // silently show unrelated results for whatever the old view's page 3
    // happened to be.
    params.delete("page");

    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
    });
  }

  // Always points at the pushParams from the MOST RECENT render, not
  // whichever one was in scope when a debounced call was scheduled.
  // pushParams closes over `sort`/`q`/`searchParams`, so without this, a
  // sort click landing while a search debounce is still pending — a normal
  // sequence, not an edge case, since a click can easily land inside the
  // 300ms window — re-renders with a new pushParams reflecting the new
  // sort, but the already-scheduled timeout still fires the STALE one it
  // captured at typing time, silently reverting that sort change back to
  // default the moment the search commits.
  const pushParamsRef = useRef(pushParams);
  useEffect(() => {
    pushParamsRef.current = pushParams;
  });

  function handleSearchChange(value: string) {
    setSearchInput(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      pushParamsRef.current({ q: value });
    }, SEARCH_DEBOUNCE_MS);
  }

  return (
    <div className="flex gap-2 items-center mb-6">
      <div className="relative flex-1">
        {isPending ? (
          <div
            role="status"
            aria-label="Loading"
            className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 rounded-full border-2 border-brand-tint border-t-brand animate-spin pointer-events-none"
          />
        ) : (
          <SearchIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-subtle pointer-events-none" />
        )}
        <input
          type="search"
          value={searchInput}
          onChange={(event) => handleSearchChange(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder.replace(/…$/, "")}
          // text-base, not text-sm, below md — iOS Safari auto-zooms the
          // page when focusing an input under 16px.
          className="w-full pl-10 pr-4 py-2.5 rounded-full border border-line bg-surface text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-brand"
        />
      </div>

      <div ref={sortMenuRef} className="relative shrink-0 sm:hidden">
        <button
          type="button"
          onClick={() => setIsSortMenuOpen((open) => !open)}
          aria-haspopup="menu"
          aria-expanded={isSortMenuOpen}
          aria-label={`Sort: ${SORT_LABELS[sort]}`}
          className="size-[42px] flex items-center justify-center rounded-full bg-brand-tint text-brand-dark hover:bg-brand-tint-hover transition-colors"
        >
          <SortIcon className="size-[18px]" />
        </button>
        {isSortMenuOpen && (
          <div
            role="menu"
            className="absolute right-0 top-[calc(100%+0.5rem)] z-10 min-w-32 rounded-xl border border-line bg-surface shadow-lg overflow-hidden"
          >
            {(Object.keys(SORT_LABELS) as Array<"new" | "old">).map((value) => (
              <button
                key={value}
                type="button"
                role="menuitemradio"
                aria-checked={sort === value}
                onClick={() => {
                  pushParams({ sort: value });
                  setIsSortMenuOpen(false);
                }}
                className={cn(
                  "block w-full text-left px-4 py-2.5 text-sm font-bold transition-colors",
                  sort === value ? "bg-brand-tint text-brand-dark" : "hover:bg-hover",
                )}
              >
                {SORT_LABELS[value]}
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        className={cn(
          "hidden sm:flex gap-1.5 shrink-0 transition-opacity",
          isPending && "opacity-60",
        )}
        role="group"
        aria-label="Sort order"
      >
        {(Object.keys(SORT_LABELS) as Array<"new" | "old">).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => pushParams({ sort: value })}
            aria-pressed={sort === value}
            className={cn(
              "px-4 py-2 rounded-full text-sm font-bold transition-colors",
              sort === value
                ? "bg-brand text-white"
                : "bg-brand-tint text-brand-dark hover:bg-brand-tint-hover",
            )}
          >
            {SORT_LABELS[value]}
          </button>
        ))}
      </div>
    </div>
  );
}
