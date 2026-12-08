import { describe, expect, it } from "vitest";
import { groupByMonth } from "@/lib/timeline";

const post = (id: string, iso: string) => ({ id, publishedAt: new Date(iso) });

describe("groupByMonth", () => {
  it("groups by month in Japan time, not UTC", () => {
    // 2026-10-31 20:00 UTC is already Nov 1 05:00 in Tokyo.
    const groups = groupByMonth([
      post("a", "2026-10-31T20:00:00Z"),
      post("b", "2026-10-31T10:00:00Z"),
    ]);
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ["November 2026", ["a"]],
      ["October 2026", ["b"]],
    ]);
  });

  it("keeps newest-first order", () => {
    const groups = groupByMonth([
      post("a", "2026-11-05T00:00:00Z"),
      post("b", "2026-11-01T00:00:00Z"),
      post("c", "2026-09-20T00:00:00Z"),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["2026-11", "2026-09"]);
    expect(groups[0].items.map((i) => i.id)).toEqual(["a", "b"]);
  });

  it("keeps oldest-first order", () => {
    const groups = groupByMonth([
      post("c", "2026-09-20T00:00:00Z"),
      post("b", "2026-11-01T00:00:00Z"),
      post("a", "2026-11-05T00:00:00Z"),
    ]);
    expect(groups.map((g) => g.key)).toEqual(["2026-09", "2026-11"]);
  });

  it("skips unpublished items and handles empty input", () => {
    expect(groupByMonth([{ id: "x", publishedAt: null }])).toEqual([]);
    expect(groupByMonth([])).toEqual([]);
  });
});
