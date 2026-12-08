"use server";

import { getSession } from "@/lib/session";
import { EMPTY_BATCH, loadTimelineBatch, type TimelineBatch } from "@/lib/timeline-batch";

// The one endpoint for loading more of a list (specs/020-load-as-you-scroll/
// plan.md §2). Every export of a "use server" file is callable by anyone who
// can reach the site, so it checks the session itself (not just proxy.ts's
// gate, per lib/require-author.ts) before the plain module does any work.
// Readable by both roles. Don't add logic here.
export async function loadMoreTimeline(raw: unknown): Promise<TimelineBatch> {
  const session = await getSession();
  if (!session.role) return EMPTY_BATCH;
  return loadTimelineBatch(raw);
}
