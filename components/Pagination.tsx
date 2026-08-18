import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "@/components/icons";
import { buttonClasses } from "@/components/Button";

// Plain <Link>s, not client-side router.push — carries the full current
// query string forward with only `page` swapped, so it works without JS
// and preserves sort/search across pages by construction (it's just
// re-emitting the params already in the page's own URL).
export default function Pagination({
  page,
  totalPages,
  sort,
  q,
  basePath = "/",
}: {
  page: number;
  totalPages: number;
  sort: "new" | "old";
  q: string | null;
  basePath?: string;
}) {
  if (totalPages <= 1) return null;

  function hrefForPage(targetPage: number) {
    const params = new URLSearchParams();
    if (sort !== "new") params.set("sort", sort);
    if (q) params.set("q", q);
    if (targetPage > 1) params.set("page", String(targetPage));
    const query = params.toString();
    return query ? `${basePath}?${query}` : basePath;
  }

  return (
    <nav
      aria-label="Timeline pages"
      className="flex items-center justify-center gap-4 mt-8"
    >
      {page > 1 ? (
        <Link
          href={hrefForPage(page - 1)}
          aria-label="Previous page"
          className={buttonClasses({ variant: "ghost", size: "sm" })}
        >
          <ChevronLeftIcon className="size-4" />
          Prev
        </Link>
      ) : (
        <span
          aria-hidden="true"
          className={buttonClasses({ variant: "ghost", size: "sm", className: "opacity-40" })}
        >
          <ChevronLeftIcon className="size-4" />
          Prev
        </span>
      )}

      <span className="text-sm text-subtle font-medium">
        Page {page} of {totalPages}
      </span>

      {page < totalPages ? (
        <Link
          href={hrefForPage(page + 1)}
          aria-label="Next page"
          className={buttonClasses({ variant: "ghost", size: "sm" })}
        >
          Next
          <ChevronRightIcon className="size-4" />
        </Link>
      ) : (
        <span
          aria-hidden="true"
          className={buttonClasses({ variant: "ghost", size: "sm", className: "opacity-40" })}
        >
          Next
          <ChevronRightIcon className="size-4" />
        </span>
      )}
    </nav>
  );
}
