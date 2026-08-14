// Cadence math for the comment anti-spam check (lib/actions/comments.ts) —
// kept pure and DB-free so it's unit-testable, same split as
// lib/sanitize-comment.ts and lib/group-comments.ts.
//
// Generous on purpose (constitution: don't lock out legitimate readers
// behind carrier-grade NAT, same reasoning as 001-japan-blog-mvp/plan.md's
// unused login fallback limiter) — this is meant to stop a script hammering
// the form, not to rate-limit a normal back-and-forth conversation.
export const COMMENT_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
export const COMMENT_RATE_LIMIT_MAX_ATTEMPTS = 8;

export function isRateLimited(
  recentAttemptTimestamps: Date[],
  now: Date = new Date(),
): boolean {
  const cutoff = now.getTime() - COMMENT_RATE_LIMIT_WINDOW_MS;
  const withinWindow = recentAttemptTimestamps.filter(
    (t) => t.getTime() > cutoff,
  );
  return withinWindow.length >= COMMENT_RATE_LIMIT_MAX_ATTEMPTS;
}
