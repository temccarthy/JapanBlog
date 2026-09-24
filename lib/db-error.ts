import { NeonDbError } from "@neondatabase/serverless";

// drizzle-orm wraps every driver-level error in its own DrizzleQueryError,
// with the real NeonDbError at `.cause` — a plain `error instanceof
// NeonDbError` check on a thrown insert/update error is always false as
// of drizzle-orm@0.45, silently missing every unique-violation (23505) or
// serialization-failure (40001) catch built on it. This unwraps one level
// to find the real driver error, if there is one.
export function asNeonDbError(error: unknown): NeonDbError | null {
  if (error instanceof NeonDbError) return error;
  if (error instanceof Error && error.cause instanceof NeonDbError) return error.cause;
  return null;
}
