"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SearchIcon, CloseIcon } from "@/components/icons";

const SEARCH_DEBOUNCE_MS = 300;

// The search field that opens under the top bar (specs/018 plan §5). URL
// driven (?q=) so a search is shareable, as in specs/007: it searches
// galleries from /galleries and posts from everywhere else. Debounced so
// typing doesn't re-query per keystroke.
export default function SearchRow({
  q,
  autoFocus,
  onClose,
}: {
  q: string | null;
  autoFocus: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const inGalleries = pathname === "/galleries" || pathname.startsWith("/galleries/");
  const target = inGalleries ? "/galleries" : "/";
  const placeholder = inGalleries ? "Search galleries…" : "Search posts…";

  // A new query re-queries the server, which can take a beat; the spinner
  // stops the wait reading as a dead keystroke.
  const [isPending, startTransition] = useTransition();
  const [value, setValue] = useState(q ?? "");

  // Resync when `q` changes from outside typing (back/forward, a link).
  const [prevQ, setPrevQ] = useState(q);
  if (q !== prevQ) {
    setPrevQ(q);
    setValue(q ?? "");
  }

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  function commit(next: string) {
    // Keep the sort when staying on the same list; a new list starts fresh.
    const params = new URLSearchParams(pathname === target ? searchParams.toString() : "");
    params.delete("page");
    if (next.trim().length === 0) params.delete("q");
    else params.set("q", next);
    const query = params.toString();
    startTransition(() => {
      router.push(query ? `${target}?${query}` : target, { scroll: false });
    });
  }

  function onChange(next: string) {
    setValue(next);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => commit(next), SEARCH_DEBOUNCE_MS);
  }

  function clear() {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setValue("");
    if (q) commit("");
  }

  return (
    <div className="border-t border-line">
      <div className="mx-auto max-w-6xl px-4 md:px-6 py-2.5">
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            if (debounceRef.current) clearTimeout(debounceRef.current);
            commit(value);
          }}
          className="relative"
        >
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
            value={value}
            autoFocus={autoFocus}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && value.length === 0) onClose();
            }}
            placeholder={placeholder}
            aria-label={placeholder.replace(/…$/, "")}
            // text-base, not text-sm, below md: iOS Safari zooms the page
            // when an input under 16px takes focus.
            className="w-full pl-10 pr-10 py-2.5 rounded-full border border-line bg-surface text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-brand [&::-webkit-search-cancel-button]:appearance-none"
          />
          {value.length > 0 && (
            <button
              type="button"
              onClick={clear}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-full text-subtle transition-colors hover:bg-hover hover:text-brand-dark"
            >
              <CloseIcon className="size-4" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
