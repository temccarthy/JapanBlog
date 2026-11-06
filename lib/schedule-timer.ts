import { and, gt, isNotNull, isNull, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts } from "@/lib/db/schema";

// One-shot wake-up calls via Upstash QStash (013-scheduled-posts/plan.md §4).
// A timer only wakes the publish route; the database stays the source of
// truth, so a stale or duplicate timer finds nothing due and exits.

// QStash's free tier caps delays at 7 days; stay inside it.
export const MAX_ARM_AHEAD_MS = 6 * 24 * 60 * 60 * 1000;

// Keeps a timer on a slightly fast clock from arriving before
// `scheduled_at <= now()` is true in the database.
const MARGIN_SECONDS = 30;

const PUBLISH_PATH = "/api/cron/publish-scheduled";

export async function armPublishTimer(at: Date): Promise<void> {
  if (process.env.VERCEL_ENV !== "production") {
    console.log(
      `Skipping QStash timer for ${at.toISOString()} outside production.`,
    );
    return;
  }

  const token = process.env.QSTASH_TOKEN;
  const secret = process.env.SCHEDULED_PUBLISH_SECRET;
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  // Must not skip quietly: that would be the silent failure the spec rules out.
  if (!token || !secret || !host) {
    throw new Error(
      "QSTASH_TOKEN, SCHEDULED_PUBLISH_SECRET and VERCEL_PROJECT_PRODUCTION_URL must be set to schedule posts.",
    );
  }

  const base = process.env.QSTASH_URL ?? "https://qstash.upstash.io";
  const destination = `https://${host}${PUBLISH_PATH}`;
  const notBefore = Math.floor(at.getTime() / 1000) + MARGIN_SECONDS;

  const response = await fetch(`${base}/v2/publish/${destination}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Upstash-Not-Before": String(notBefore),
      "Upstash-Forward-Authorization": `Bearer ${secret}`,
    },
  });
  if (!response.ok) {
    throw new Error(
      `QStash publish failed: ${response.status} ${await response.text()}`,
    );
  }
}

// Daily: arm every draft scheduled within the window QStash accepts, so an
// item picks up a timer about 5 to 6 days out even if a run is missed.
// Duplicates are harmless (plan §4). Each item is armed on its own so one
// failure doesn't strand the rest; it still throws at the end so the cron
// route reports the rearm as failed.
export async function rearmUpcomingTimers(): Promise<void> {
  const upcoming = await db
    .select({ scheduledAt: posts.scheduledAt })
    .from(posts)
    .where(
      and(
        isNull(posts.publishedAt),
        isNotNull(posts.scheduledAt),
        gt(posts.scheduledAt, new Date()),
        lte(posts.scheduledAt, new Date(Date.now() + MAX_ARM_AHEAD_MS)),
      ),
    );

  let failed = 0;
  for (const { scheduledAt } of upcoming) {
    if (!scheduledAt) continue;
    try {
      await armPublishTimer(scheduledAt);
    } catch (error) {
      failed++;
      console.error(
        `Re-arming timer for ${scheduledAt.toISOString()} failed:`,
        error,
      );
    }
  }
  if (failed > 0) {
    throw new Error(
      `Failed to re-arm ${failed} of ${upcoming.length} scheduled publish timers.`,
    );
  }
}
