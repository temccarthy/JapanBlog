import { unstable_rethrow } from "next/navigation";

/**
 * Turns a failed mutation's error into a user-facing message. Rethrows
 * Next.js control-flow errors first (e.g. the redirect() requireAuthor()
 * throws on a stale session) so they reach Next's own boundary and actually
 * navigate, instead of being swallowed and reported as an ordinary failure.
 */
export function describeMutationError(error: unknown, fallback: string): string {
  unstable_rethrow(error);
  return error instanceof Error ? error.message : fallback;
}
