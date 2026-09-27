import { buttonClasses } from "@/components/Button";
import { cn } from "@/lib/cn";

// Shared body for the app's error boundaries (app/error.tsx,
// app/(authenticated)/error.tsx, app/global-error.tsx) so the copy and
// recovery actions live in one place. Deliberately generic: a boundary
// can't tell a deploy in progress from a permanent bug, so it doesn't
// claim to know.
//
// Uses a plain <a> for home, not next/link: global-error renders outside
// the root layout, and a full page load is the safest recovery from a
// broken client state anyway.
export default function ErrorMessage({ retry }: { retry: () => void }) {
  return (
    <main className="flex-1 flex flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-6xl mb-4" aria-hidden>
        🛠️
      </p>
      <h1 className="text-xl font-extrabold mb-2">Sorry, something went wrong</h1>
      <p className="text-subtle mb-6 max-w-sm">
        This page hit a snag. Try again, or head back home. If it keeps
        happening, the site may be getting an update, so check back a little
        later.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className={buttonClasses()}
        >
          Try again
        </button>
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className={cn(buttonClasses({ variant: "ghost" }))}>
          Go home
        </a>
      </div>
    </main>
  );
}
