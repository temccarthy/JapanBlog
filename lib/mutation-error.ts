import { unstable_rethrow } from "next/navigation";

// Whether this came from the database, whose text quotes SQL and must never
// reach the screen. Told apart by name and message rather than instanceof:
// this file also runs in the browser, so it can't import the driver.
// "Failed query:" is how Drizzle's wrapper always begins; lib/db-error.ts
// is the server-side version that gets at the error's code.
export function isDatabaseError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "NeonDbError" || error.message.startsWith("Failed query:"))
  );
}

/**
 * Turns a failed mutation's error into a user-facing message. Rethrows
 * Next.js control-flow errors first (e.g. the redirect() requireAuthor()
 * throws on a stale session) so they reach Next's own boundary and actually
 * navigate, instead of being swallowed and reported as an ordinary failure.
 * A database error is logged and gives the fallback.
 */
export function describeMutationError(error: unknown, fallback: string): string {
  unstable_rethrow(error);
  if (isDatabaseError(error)) {
    console.error(error);
    return fallback;
  }
  return error instanceof Error ? error.message : fallback;
}
