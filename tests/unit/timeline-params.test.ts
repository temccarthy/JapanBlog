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

  it("ignores an old ?page= link and returns only sort and q", () => {
    const fromUrl = { sort: "old", q: "kyoto", page: "3" };
    expect(parseTimelineParams(fromUrl)).toEqual({
      sort: "old",
      q: "kyoto",
    });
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
