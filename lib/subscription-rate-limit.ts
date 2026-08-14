// Cadence math for the subscribe-form anti-spam check
// (lib/actions/subscriptions.ts) — kept pure and DB-free so it's
// unit-testable, same split as lib/comment-rate-limit.ts.
//
// Tighter than comments' (8/5min): subscribing is a rare, deliberate
// action, not a back-and-forth conversation, so there's no legitimate
// reason for one IP to submit this form repeatedly in a short window
// (003-subscriptions/plan.md §8).
export const SUBSCRIPTION_RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
export const SUBSCRIPTION_RATE_LIMIT_MAX_ATTEMPTS = 3;

export function isRateLimited(
  recentAttemptTimestamps: Date[],
  now: Date = new Date(),
): boolean {
  const cutoff = now.getTime() - SUBSCRIPTION_RATE_LIMIT_WINDOW_MS;
  const withinWindow = recentAttemptTimestamps.filter(
    (t) => t.getTime() > cutoff,
  );
  return withinWindow.length >= SUBSCRIPTION_RATE_LIMIT_MAX_ATTEMPTS;
}
