import { describe, expect, it } from "vitest";
import { isValidBearer } from "@/lib/bearer";

describe("isValidBearer", () => {
  it("accepts the exact bearer header", () => {
    expect(isValidBearer("Bearer s3cret", "s3cret")).toBe(true);
  });

  it("rejects a missing header", () => {
    expect(isValidBearer(null, "s3cret")).toBe(false);
  });

  it("rejects a wrong secret of the same length", () => {
    expect(isValidBearer("Bearer s3creX", "s3cret")).toBe(false);
  });

  it("rejects different lengths without throwing", () => {
    expect(isValidBearer("Bearer s3cret-and-more", "s3cret")).toBe(false);
    expect(isValidBearer("Bearer s3", "s3cret")).toBe(false);
    expect(isValidBearer("", "s3cret")).toBe(false);
  });

  it("rejects the bare secret without the Bearer prefix", () => {
    expect(isValidBearer("s3cret", "s3cret")).toBe(false);
  });
});
