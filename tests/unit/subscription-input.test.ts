import { describe, expect, it } from "vitest";
import { parseSubscriptionInput } from "@/lib/subscription-input";

const NO_FREQUENCY = "Choose a frequency.";
const parse = (email: FormDataEntryValue | null, frequency: FormDataEntryValue | null) =>
  parseSubscriptionInput(email, frequency, NO_FREQUENCY);

describe("parseSubscriptionInput", () => {
  it("tidies the address and keeps the frequency", () => {
    expect(parse("  Mom@Example.COM ", "weekly")).toEqual({
      ok: true,
      email: "mom@example.com",
      frequency: "weekly",
    });
    expect(parse("mom@example.com", "immediate")).toMatchObject({ frequency: "immediate" });
  });

  it("asks for a missing address", () => {
    expect(parse(null, "weekly")).toEqual({ ok: false, error: "Email is required." });
    expect(parse("   ", "weekly")).toEqual({ ok: false, error: "Email is required." });
  });

  it.each(["mom", "mom@example", "mom @example.com", "@example.com"])(
    "refuses %j as an address",
    (email) => {
      expect(parse(email, "weekly")).toEqual({
        ok: false,
        error: "Enter a valid email address.",
      });
    },
  );

  it("refuses a missing or made-up frequency, in the caller's words", () => {
    expect(parse("mom@example.com", null)).toEqual({ ok: false, error: NO_FREQUENCY });
    expect(parse("mom@example.com", "hourly")).toEqual({ ok: false, error: NO_FREQUENCY });
  });
});
