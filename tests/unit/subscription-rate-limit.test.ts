import { describe, expect, it } from "vitest";
import {
  isRateLimited,
  SUBSCRIPTION_RATE_LIMIT_MAX_ATTEMPTS,
  SUBSCRIPTION_RATE_LIMIT_WINDOW_MS,
} from "@/lib/subscription-rate-limit";

describe("isRateLimited", () => {
  const now = new Date("2026-08-14T12:00:00Z");

  it("is not limited with no prior attempts", () => {
    expect(isRateLimited([], now)).toBe(false);
  });

  it("is not limited with fewer than the threshold within the window", () => {
    const attempts = Array.from(
      { length: SUBSCRIPTION_RATE_LIMIT_MAX_ATTEMPTS - 1 },
      () => new Date(now.getTime() - 1000),
    );
    expect(isRateLimited(attempts, now)).toBe(false);
  });

  it("is limited once the threshold is reached within the window", () => {
    const attempts = Array.from(
      { length: SUBSCRIPTION_RATE_LIMIT_MAX_ATTEMPTS },
      () => new Date(now.getTime() - 1000),
    );
    expect(isRateLimited(attempts, now)).toBe(true);
  });

  it("ignores attempts outside the window", () => {
    const attempts = Array.from(
      { length: SUBSCRIPTION_RATE_LIMIT_MAX_ATTEMPTS + 5 },
      () => new Date(now.getTime() - SUBSCRIPTION_RATE_LIMIT_WINDOW_MS - 1),
    );
    expect(isRateLimited(attempts, now)).toBe(false);
  });
});
