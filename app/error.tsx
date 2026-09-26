"use client";

import { useEffect } from "react";

// Catch-all for any runtime error below the root layout (e.g. the database
// is ahead of the deployed code and a query fails). Shows a friendly
// maintenance note instead of Next's bare 500. Errors in the root layout
// itself are handled by global-error.tsx.
export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex-1 flex flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-6xl mb-4" aria-hidden>
        🛠️
      </p>
      <h1 className="text-xl font-extrabold mb-2">Sorry! Maintenance going on right now</h1>
      <p className="text-subtle mb-6 max-w-sm">
        Please come back a little later.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="font-semibold text-brand hover:text-brand-dark underline"
      >
        Try again
      </button>
    </main>
  );
}
