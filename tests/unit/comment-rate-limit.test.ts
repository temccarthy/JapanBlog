import { describe, expect, it } from "vitest";
import {
  isRateLimited,
  COMMENT_RATE_LIMIT_MAX_ATTEMPTS,
  COMMENT_RATE_LIMIT_WINDOW_MS,
} from "@/lib/comment-rate-limit";

const NOW = new Date("2026-01-01T00:00:00Z");

function minutesAgo(minutes: number): Date {
  return new Date(NOW.getTime() - minutes * 60 * 1000);
}

describe("isRateLimited", () => {
  it("allows a first attempt with no history", () => {
    expect(isRateLimited([], NOW)).toBe(false);
  });

  it("allows attempts under the threshold", () => {
    const attempts = Array.from(
      { length: COMMENT_RATE_LIMIT_MAX_ATTEMPTS - 1 },
      () => minutesAgo(1),
    );
    expect(isRateLimited(attempts, NOW)).toBe(false);
  });

  it("blocks once the threshold is reached within the window", () => {
    const attempts = Array.from(
      { length: COMMENT_RATE_LIMIT_MAX_ATTEMPTS },
      () => minutesAgo(1),
    );
    expect(isRateLimited(attempts, NOW)).toBe(true);
  });

  it("ignores attempts outside the window even if there are many", () => {
    const windowMinutes = COMMENT_RATE_LIMIT_WINDOW_MS / 60_000;
    const attempts = Array.from(
      { length: COMMENT_RATE_LIMIT_MAX_ATTEMPTS * 3 },
      () => minutesAgo(windowMinutes + 1),
    );
    expect(isRateLimited(attempts, NOW)).toBe(false);
  });

  it("counts only attempts within the window when mixed with old ones", () => {
    const windowMinutes = COMMENT_RATE_LIMIT_WINDOW_MS / 60_000;
    const attempts = [
      ...Array.from({ length: 20 }, () => minutesAgo(windowMinutes + 5)),
      ...Array.from({ length: COMMENT_RATE_LIMIT_MAX_ATTEMPTS }, () => minutesAgo(1)),
    ];
    expect(isRateLimited(attempts, NOW)).toBe(true);
  });
});
