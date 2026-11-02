import { describe, expect, it } from "vitest";
import { parseScheduledAt } from "@/lib/schedule-time";

const NOW = new Date("2026-11-02T12:00:00Z");

describe("parseScheduledAt", () => {
  it("accepts a future moment", () => {
    const result = parseScheduledAt("2026-11-07T09:00:00.000Z", NOW);
    expect(result).toEqual({ ok: true, at: new Date("2026-11-07T09:00:00Z") });
  });

  it("refuses a past moment", () => {
    expect(parseScheduledAt("2026-11-01T09:00:00.000Z", NOW)).toEqual({
      ok: false,
      error: "That time has already passed.",
    });
  });

  it("refuses exactly now", () => {
    expect(parseScheduledAt(NOW.toISOString(), NOW)).toEqual({
      ok: false,
      error: "That time has already passed.",
    });
  });

  it("refuses an empty or missing value", () => {
    const expected = { ok: false, error: "Choose a day and time." };
    expect(parseScheduledAt("", NOW)).toEqual(expected);
    expect(parseScheduledAt("   ", NOW)).toEqual(expected);
    expect(parseScheduledAt(null, NOW)).toEqual(expected);
  });

  it("refuses garbage", () => {
    expect(parseScheduledAt("next tuesday-ish", NOW)).toEqual({
      ok: false,
      error: "Choose a day and time.",
    });
  });

  it("resolves an offset string to the right moment", () => {
    const result = parseScheduledAt("2026-11-07T18:00:00+09:00", NOW);
    expect(result).toEqual({ ok: true, at: new Date("2026-11-07T09:00:00Z") });
  });
});
