import { beforeEach, describe, expect, it, vi } from "vitest";

// lib/posts.ts imports the database client, which throws without a
// DATABASE_URL; the query itself isn't under test here, only what reaches it.
vi.mock("@/lib/posts", () => ({
  getTimelineBatch: vi.fn(async () => ({
    items: [{ id: "abc" }],
    hasMore: true,
    firstBody: "a body the action must not pass on",
  })),
}));

import { getTimelineBatch } from "@/lib/posts";
import { loadTimelineBatch, parseTimelineBatchRequest } from "@/lib/timeline-batch";

const valid = { kind: "post", sort: "new", q: null, offset: 20 };

describe("parseTimelineBatchRequest", () => {
  it("accepts a valid request and defaults limit to one batch", () => {
    expect(parseTimelineBatchRequest(valid)).toEqual({ ...valid, limit: 20 });
  });

  it("accepts galleries and oldest first", () => {
    expect(parseTimelineBatchRequest({ ...valid, kind: "gallery", sort: "old" })).toMatchObject({
      kind: "gallery",
      sort: "old",
    });
  });

  it.each([
    ["a non-object", "post"],
    ["null", null],
    ["a bad kind", { ...valid, kind: "draft" }],
    ["a missing kind", { sort: "new", offset: 0 }],
    ["a bad sort", { ...valid, sort: "random" }],
    ["a negative offset", { ...valid, offset: -1 }],
    ["a fractional offset", { ...valid, offset: 1.5 }],
    ["a huge offset", { ...valid, offset: 5001 }],
    ["a string offset", { ...valid, offset: "20" }],
    ["a zero limit", { ...valid, limit: 0 }],
    ["a limit over 200", { ...valid, limit: 201 }],
    ["a fractional limit", { ...valid, limit: 2.5 }],
    ["a non-string q", { ...valid, q: 42 }],
  ])("rejects %s", (_label, raw) => {
    expect(parseTimelineBatchRequest(raw)).toBeNull();
  });

  it("accepts the bounds", () => {
    expect(parseTimelineBatchRequest({ ...valid, offset: 0, limit: 1 })).not.toBeNull();
    expect(parseTimelineBatchRequest({ ...valid, offset: 5000, limit: 200 })).not.toBeNull();
  });

  it("trims q and treats a blank one as no search", () => {
    expect(parseTimelineBatchRequest({ ...valid, q: "  kyoto " })?.q).toBe("kyoto");
    expect(parseTimelineBatchRequest({ ...valid, q: "   " })?.q).toBeNull();
    expect(parseTimelineBatchRequest({ ...valid, q: undefined })?.q).toBeNull();
  });

  it("caps an overlong q at 200 characters", () => {
    expect(parseTimelineBatchRequest({ ...valid, q: "a".repeat(500) })?.q).toHaveLength(200);
  });
});

describe("loadTimelineBatch", () => {
  beforeEach(() => vi.mocked(getTimelineBatch).mockClear());

  it("returns an empty batch for bad input without querying", async () => {
    expect(await loadTimelineBatch({ ...valid, offset: -5 })).toEqual({ items: [], hasMore: false });
    expect(getTimelineBatch).not.toHaveBeenCalled();
  });

  it("queries with the validated request and drops the lead body", async () => {
    const batch = await loadTimelineBatch({ ...valid, q: " tea " });
    expect(getTimelineBatch).toHaveBeenCalledWith({ ...valid, q: "tea", limit: 20 });
    expect(batch).toEqual({ items: [{ id: "abc" }], hasMore: true });
  });
});
