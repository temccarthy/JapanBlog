import { getTimelineBatch, type TimelineBatchQuery, type TimelineItem } from "@/lib/posts";
import { TIMELINE_BATCH_SIZE } from "@/lib/timeline";

// Loading more of a list (specs/020-load-as-you-scroll/plan.md §2). A plain
// module, not a "use server" file: only the thin wrapper in
// lib/actions/timeline.ts is an endpoint, and it checks the session before
// calling in here.

export type TimelineBatch = { items: TimelineItem[]; hasMore: boolean };

export const EMPTY_BATCH: TimelineBatch = { items: [], hasMore: false };

const MAX_OFFSET = 5000;
// Only back-navigation restore asks for more than one batch at once.
const MAX_LIMIT = 200;
const MAX_QUERY_LENGTH = 200;

const isIntegerIn = (value: unknown, min: number, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;

// The action's argument comes straight from the browser, so nothing about
// its shape is trusted. Returns null for anything out of bounds.
export function parseTimelineBatchRequest(raw: unknown): TimelineBatchQuery | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { kind, sort, q, offset, limit = TIMELINE_BATCH_SIZE } = raw as Record<string, unknown>;

  if (kind !== "post" && kind !== "gallery") return null;
  if (sort !== "new" && sort !== "old") return null;
  if (!isIntegerIn(offset, 0, MAX_OFFSET)) return null;
  if (!isIntegerIn(limit, 1, MAX_LIMIT)) return null;
  if (q !== undefined && q !== null && typeof q !== "string") return null;

  const trimmed = (q ?? "").trim().slice(0, MAX_QUERY_LENGTH);
  return { kind, sort, q: trimmed.length > 0 ? trimmed : null, offset, limit };
}

// Bad input gets an empty batch, not an error: the list then simply ends.
export async function loadTimelineBatch(raw: unknown): Promise<TimelineBatch> {
  const query = parseTimelineBatchRequest(raw);
  if (!query) return EMPTY_BATCH;
  const { items, hasMore } = await getTimelineBatch(query);
  return { items, hasMore };
}
