import { describe, expect, it } from "vitest";
import { parseTimelineParams } from "@/lib/timeline";

describe("parseTimelineParams", () => {
  it("defaults sort to 'new' when omitted", () => {
    expect(parseTimelineParams({}).sort).toBe("new");
  });

  it("accepts sort=old", () => {
    expect(parseTimelineParams({ sort: "old" }).sort).toBe("old");
  });

  it("falls back to 'new' for an unrecognized sort value", () => {
    expect(parseTimelineParams({ sort: "banana" }).sort).toBe("new");
  });

  it("defaults page to 1 when omitted", () => {
    expect(parseTimelineParams({}).page).toBe(1);
  });

  it("falls back to page 1 for page=0", () => {
    expect(parseTimelineParams({ page: "0" }).page).toBe(1);
  });

  it("falls back to page 1 for a negative page", () => {
    expect(parseTimelineParams({ page: "-1" }).page).toBe(1);
  });

  it("falls back to page 1 for a non-numeric page", () => {
    expect(parseTimelineParams({ page: "abc" }).page).toBe(1);
  });

  it("falls back to page 1 for a non-integer page", () => {
    expect(parseTimelineParams({ page: "2.5" }).page).toBe(1);
  });

  it("accepts a valid page number", () => {
    expect(parseTimelineParams({ page: "3" }).page).toBe(3);
  });

  it("treats a missing q as no search", () => {
    expect(parseTimelineParams({}).q).toBeNull();
  });

  it("treats an empty q as no search", () => {
    expect(parseTimelineParams({ q: "" }).q).toBeNull();
  });

  it("treats a whitespace-only q as no search", () => {
    expect(parseTimelineParams({ q: "   " }).q).toBeNull();
  });

  it("trims surrounding whitespace from q", () => {
    expect(parseTimelineParams({ q: "  kyoto  " }).q).toBe("kyoto");
  });
});
