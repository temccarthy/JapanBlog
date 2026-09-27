"use client";

import { useEffect } from "react";
import ErrorMessage from "@/components/ErrorMessage";

// Catches a failing page inside the authenticated shell, so the nav and
// footer stay on screen and the reader can navigate away instead of being
// stranded on a dead-end page.
export default function AuthenticatedError({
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
