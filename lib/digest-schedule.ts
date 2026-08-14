// Cadence math for the digest cron (app/api/cron/digests/route.ts) — kept
// pure and DB-free so it's unit-testable, same split as
// lib/comment-rate-limit.ts. Vercel Cron always runs in UTC, so `now` and
// `lastSentAt` are compared/day-matched in UTC throughout
// (003-subscriptions/plan.md §6).
//
// The minimum-elapsed guards (not calendar-day/week equality alone) are
// what stop Vercel's up-to-~1h delivery jitter, or an accidental
// overlapping invocation, from double-sending the same digest.
const MIN_MS_BEFORE_DAILY = 20 * 60 * 60 * 1000; // ~20h
const MIN_MS_BEFORE_WEEKLY = 6 * 24 * 60 * 60 * 1000; // ~6 days

export function isDigestDue(args: {
  // 0-6 (Sunday-Saturday, UTC), only meaningful/checked for weekly cadence.
  configuredDay?: number;
  cadence: "daily" | "weekly";
  lastSentAt: Date | null;
  now: Date;
}): boolean {
  const { configuredDay, cadence, lastSentAt, now } = args;

  if (cadence === "weekly" && now.getUTCDay() !== configuredDay) {
    return false;
  }

  if (lastSentAt === null) return true;

  const elapsedMs = now.getTime() - lastSentAt.getTime();
  const minElapsedMs =
    cadence === "daily" ? MIN_MS_BEFORE_DAILY : MIN_MS_BEFORE_WEEKLY;
  return elapsedMs >= minElapsedMs;
}
