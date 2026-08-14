import { describe, expect, it } from "vitest";
import { normalizeEmail } from "@/lib/normalize-email";

describe("normalizeEmail", () => {
  it("trims surrounding whitespace", () => {
    expect(normalizeEmail("  a@example.com  ")).toBe("a@example.com");
  });

  it("lowercases the whole address", () => {
    expect(normalizeEmail("Alice@Example.COM")).toBe("alice@example.com");
  });

  it("is a no-op on an already-normalized address", () => {
    expect(normalizeEmail("bob@example.com")).toBe("bob@example.com");
  });
});
