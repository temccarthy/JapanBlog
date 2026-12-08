import Link from "next/link";
import { buttonClasses } from "@/components/Button";

// "Newest first / Oldest first" for a list heading. Plain links carrying the
// current search, so it works without JS and a view stays shareable
// (specs/007). Changing the order starts again at the first page.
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

  return (
    <nav aria-label="Sort order" className="flex gap-1.5 shrink-0">
      {(["new", "old"] as const).map((value) => (
        <Link
          key={value}
          href={hrefFor(value)}
          aria-current={sort === value ? "true" : undefined}
          className={buttonClasses({
            size: "sm",
            variant: sort === value ? "primary" : "ghost",
          })}
        >
          {value === "new" ? "Newest first" : "Oldest first"}
        </Link>
      ))}
    </nav>
  );
}
