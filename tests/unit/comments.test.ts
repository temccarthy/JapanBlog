import { describe, expect, it } from "vitest";
import { sanitizeCommentInput } from "@/lib/sanitize-comment";

describe("sanitizeCommentInput", () => {
  it("trims whitespace from name and body", () => {
    const result = sanitizeCommentInput("  Alice  ", "  hello there  ");
    expect(result).toEqual({
      ok: true,
      value: { authorName: "Alice", body: "hello there" },
    });
  });

  it("strips control characters but keeps newlines and tabs", () => {
    const result = sanitizeCommentInput(
      "Alice",
      "line one\x00\x07\nline two\ttabbed",
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.body).toBe("line one\nline two\ttabbed");
    }
  });

  it("collapses 3+ consecutive blank lines to one", () => {
    const result = sanitizeCommentInput("Alice", "para one\n\n\n\n\npara two");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.body).toBe("para one\n\npara two");
    }
  });

  it("rejects an empty-after-trim name", () => {
    const result = sanitizeCommentInput("   ", "a real comment");
    expect(result).toEqual({ ok: false, error: "Name is required." });
  });

  it("rejects an empty-after-trim body", () => {
    const result = sanitizeCommentInput("Alice", "   ");
    expect(result).toEqual({ ok: false, error: "Comment is required." });
  });

  it("rejects a name over 80 characters", () => {
    const result = sanitizeCommentInput("a".repeat(81), "hello");
    expect(result.ok).toBe(false);
  });

  it("rejects a body over 2000 characters", () => {
    const result = sanitizeCommentInput("Alice", "a".repeat(2001));
    expect(result.ok).toBe(false);
  });

  it("accepts non-string input as empty and rejects it", () => {
    const result = sanitizeCommentInput(undefined, undefined);
    expect(result).toEqual({ ok: false, error: "Name is required." });
  });

  it("does not interpret HTML — it is left as literal text", () => {
    const result = sanitizeCommentInput("Alice", "<script>alert(1)</script>");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.body).toBe("<script>alert(1)</script>");
    }
  });
});
