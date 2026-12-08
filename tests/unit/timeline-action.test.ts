import { beforeEach, describe, expect, it, vi } from "vitest";

// The load-more Server Action's own session check, which the E2E suite can't
// reach: over HTTP, proxy.ts always turns an unauthenticated call away
// first. This is the defense in depth for a middleware bypass
// (lib/require-author.ts), so it's tested on its own.
const session: { role?: "reader" | "author" } = {};
vi.mock("@/lib/session", () => ({ getSession: vi.fn(async () => session) }));
vi.mock("@/lib/timeline-batch", () => ({
  EMPTY_BATCH: { items: [], hasMore: false },
  loadTimelineBatch: vi.fn(async () => ({ items: [{ id: "abc" }], hasMore: false })),
}));

import { loadMoreTimeline } from "@/lib/actions/timeline";
import { loadTimelineBatch } from "@/lib/timeline-batch";

const request = { kind: "post", sort: "new", offset: 0 };

describe("loadMoreTimeline", () => {
  beforeEach(() => {
    delete session.role;
    vi.mocked(loadTimelineBatch).mockClear();
  });

  it("returns no items without a session, without querying", async () => {
    expect(await loadMoreTimeline(request)).toEqual({ items: [], hasMore: false });
    expect(loadTimelineBatch).not.toHaveBeenCalled();
  });

  it.each(["reader", "author"] as const)("loads for the %s role", async (role) => {
    session.role = role;
    expect(await loadMoreTimeline(request)).toEqual({ items: [{ id: "abc" }], hasMore: false });
    expect(loadTimelineBatch).toHaveBeenCalledWith(request);
  });
});
