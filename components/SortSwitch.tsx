import Link from "next/link";
import { cn } from "@/lib/cn";

// "Newest first / Oldest first" for a list heading. Plain links carrying the
// current search, so it works without JS and a view stays shareable
// (specs/007). Changing the order starts again at the top of the list.
export default function SortSwitch({
  sort,
  q,
  basePath = "/",
}: {
  sort: "new" | "old";
  q: string | null;
  basePath?: string;
}) {
  function hrefFor(target: "new" | "old") {
    const params = new URLSearchParams();
    if (target === "old") params.set("sort", "old");
    if (q) params.set("q", q);
    const query = params.toString();
    return query ? `${basePath}?${query}` : basePath;
  }

  // A grey track with the chosen order on a white chip: neutral, so it
  // never competes with the lead post's blue "Read the post" button above
  // it (chosen by Tim from the prototype on 2026-12-08).
  return (
    <nav aria-label="Sort order" className="flex shrink-0 max-w-full rounded-full bg-hover p-1">
      {(["new", "old"] as const).map((value) => (
        <Link
          key={value}
          href={hrefFor(value)}
          aria-current={sort === value ? "true" : undefined}
          aria-label={value === "new" ? "Newest first" : "Oldest first"}
          className={cn(
            // Sized to its word, with padding that eases from 1rem down to
            // 0.5rem on a narrow screen: at 200% text on a 320px phone the
            // two halves still fit, with the same space either side.
            "flex-auto min-w-0 text-center rounded-full px-[clamp(0.5rem,4.2vw,1rem)] py-1.5 text-sm font-semibold transition-colors",
            sort === value ? "bg-surface text-ink shadow-sm" : "text-subtle hover:text-ink",
          )}
        >
          {value === "new" ? "Newest" : "Oldest"}
        </Link>
      ))}
    </nav>
  );
}
