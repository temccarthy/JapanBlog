"use client";

import { useEffect } from "react";
import ErrorMessage from "@/components/ErrorMessage";

// Catch-all for runtime errors below the root layout on pages outside the
// (authenticated) group, e.g. /login. Signed-in pages are caught closer to
// the source by app/(authenticated)/error.tsx, which keeps the nav. Errors
// in the root layout itself are handled by global-error.tsx.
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

  return <ErrorMessage retry={retry} />;
}
