"use client";

import { useEffect } from "react";
import ErrorMessage from "@/components/ErrorMessage";
import "./globals.css";

// Last-resort boundary for when the root layout itself fails. It replaces
// the whole document, so it supplies its own <html>/<body> and imports
// globals.css (the root layout's import isn't in play here). The site's
// fonts come from the layout, so the system font stack is used instead.
export default function GlobalError({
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
    <html lang="en">
      <body className="min-h-full flex flex-col">
        <title>Something went wrong</title>
        <ErrorMessage retry={retry} />
      </body>
    </html>
  );
}
