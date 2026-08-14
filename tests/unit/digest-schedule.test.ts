import { describe, expect, it } from "vitest";
import { isDigestDue } from "@/lib/digest-schedule";

// A Wednesday, 12:00 UTC.
const NOW = new Date("2026-08-12T12:00:00Z");

describe("isDigestDue", () => {
  describe("daily cadence", () => {
    it("is due on first run (lastSentAt null)", () => {
      expect(
        isDigestDue({ cadence: "daily", lastSentAt: null, now: NOW }),
      ).toBe(true);
    });

    it("is not due if sent less than ~20h ago", () => {
      const lastSentAt = new Date(NOW.getTime() - 10 * 60 * 60 * 1000);
      expect(isDigestDue({ cadence: "daily", lastSentAt, now: NOW })).toBe(
        false,
      );
    });

    it("is due once at least ~20h have elapsed", () => {
      const lastSentAt = new Date(NOW.getTime() - 21 * 60 * 60 * 1000);
      expect(isDigestDue({ cadence: "daily", lastSentAt, now: NOW })).toBe(
        true,
      );
    });
  });

  describe("weekly cadence", () => {
    it("is not due on a day that doesn't match, regardless of lastSentAt", () => {
      expect(
        isDigestDue({
          cadence: "weekly",
          configuredDay: NOW.getUTCDay() + 1,
          lastSentAt: null,
          now: NOW,
        }),
      ).toBe(false);
    });

    it("is due on the matching day on first run", () => {
      expect(
        isDigestDue({
          cadence: "weekly",
          configuredDay: NOW.getUTCDay(),
          lastSentAt: null,
          now: NOW,
        }),
      ).toBe(true);
    });

    it("is due on the matching day once at least ~6 days have elapsed", () => {
      const lastSentAt = new Date(NOW.getTime() - 7 * 24 * 60 * 60 * 1000);
      expect(
        isDigestDue({
          cadence: "weekly",
          configuredDay: NOW.getUTCDay(),
          lastSentAt,
          now: NOW,
        }),
      ).toBe(true);
    });

    it("is not due on the matching day if sent recently (jitter double-fire guard)", () => {
      const lastSentAt = new Date(NOW.getTime() - 60 * 60 * 1000);
      expect(
        isDigestDue({
          cadence: "weekly",
          configuredDay: NOW.getUTCDay(),
          lastSentAt,
          now: NOW,
        }),
      ).toBe(false);
    });
  });
});
