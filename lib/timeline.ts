// Pure, DB-free helpers for timeline browsing (specs/007-timeline-browsing).
// Kept separate from lib/posts.ts (which owns the actual query) so they're
// unit-testable without a DATABASE_URL — lib/db/index.ts throws at import
// time when that env var isn't set, which a plain Vitest run doesn't have.

export const TIMELINE_PAGE_SIZE = 20;

export type TimelineSort = "new" | "old";

export type TimelineParams = {
  sort: TimelineSort;
  q: string | null;
  page: number;
};

// Deliberately separated from getTimelinePosts (which needs the DB to
// clamp `page` against the real result count) — this half has real edge
// cases of its own (malformed sort/page values, whitespace-only search)
// worth unit-testing in isolation. A stale bookmarked or hand-edited URL
// should always resolve to *something* sane, never a broken query.
export function parseTimelineParams(raw: {
  sort?: string;
  q?: string;
  page?: string;
}): TimelineParams {
  const sort: TimelineSort = raw.sort === "old" ? "old" : "new";

  const trimmedQ = raw.q?.trim() ?? "";
  const q = trimmedQ.length > 0 ? trimmedQ : null;

  const parsedPage = Number(raw.page);
  const page = Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  return { sort, q, page };
}

const SNIPPET_WINDOW = 50;

// Lightweight, not a full Markdown parse — this only feeds a plain-text
// preview string, not rendered content, so it doesn't need
// lib/sanitize.ts's rigor. Strips the syntax most likely to land mid-
// snippet and read as noise.
function stripMarkdownForSnippet(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // [text](url) -> text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s+/gm, "")
    .replace(/^[-*+]\s+/gm, "")
    .replace(/[*_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Builds a short excerpt around the first match of `query` in `body`, for
// display when a post matches on body text but not its title. Works over
// code-point arrays (Array.from), not raw string indices — avoids
// splitting a surrogate-pair emoji in half at the window boundary. Returns
// null when `query` isn't actually present in the stripped text (e.g. it
// only matched inside Markdown syntax that got stripped away), so the
// caller can fall back to showing no snippet rather than a misleading one.
export function buildSnippet(body: string, query: string): string | null {
  const queryChars = Array.from(query.toLowerCase());
  if (queryChars.length === 0) return null;

  const stripped = stripMarkdownForSnippet(body);
  const strippedChars = Array.from(stripped);
  const lowerChars = Array.from(stripped.toLowerCase());

  let startChar = -1;
  for (let i = 0; i <= lowerChars.length - queryChars.length; i++) {
    let matches = true;
    for (let j = 0; j < queryChars.length; j++) {
      if (lowerChars[i + j] !== queryChars[j]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      startChar = i;
      break;
    }
  }
  if (startChar === -1) return null;

  const endChar = startChar + queryChars.length;
  const windowStart = Math.max(0, startChar - SNIPPET_WINDOW);
  const windowEnd = Math.min(strippedChars.length, endChar + SNIPPET_WINDOW);

  const prefix = windowStart > 0 ? "…" : "";
  const suffix = windowEnd < strippedChars.length ? "…" : "";

  return prefix + strippedChars.slice(windowStart, windowEnd).join("") + suffix;
}

// Month headings for the home list. Grouped in Japan time so a post
// published late on the 30th, Tokyo time, sits under the right month even
// though it's still the 30th (or the previous month) in UTC; the same zone
// lib/format-date.ts uses, so headings agree with each card's date. Keeps
// the order of `items` and gives a month that appears in several places
// (it shouldn't, in a sorted list) one group.
const monthKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  timeZone: "Asia/Tokyo",
});
const monthLabelFormatter = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "long",
  timeZone: "Asia/Tokyo",
});

export type MonthGroup<T> = { key: string; label: string; items: T[] };

export function groupByMonth<T extends { publishedAt: Date | null }>(
  items: T[],
): MonthGroup<T>[] {
  const groups = new Map<string, MonthGroup<T>>();
  for (const item of items) {
    if (!item.publishedAt) continue;
    const key = monthKeyFormatter.format(item.publishedAt); // "2026-10"
    let group = groups.get(key);
    if (!group) {
      group = { key, label: monthLabelFormatter.format(item.publishedAt), items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }
  return [...groups.values()];
}
