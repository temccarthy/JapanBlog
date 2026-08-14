import { describe, expect, it } from "vitest";
import { generateSubscriptionToken } from "@/lib/subscription-token";

describe("generateSubscriptionToken", () => {
  it("returns a URL-safe base64 string with no padding", () => {
    const token = generateSubscriptionToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("is long enough to be unguessable (256 bits, base64url)", () => {
    const token = generateSubscriptionToken();
    expect(token.length).toBeGreaterThanOrEqual(40);
  });

  it("generates distinct tokens across calls", () => {
    const tokens = new Set(
      Array.from({ length: 50 }, () => generateSubscriptionToken()),
    );
    expect(tokens.size).toBe(50);
  });
});
