import { describe, expect, it } from "vitest";
import { excerptFromMarkdown } from "@/lib/email-excerpt";

describe("excerptFromMarkdown", () => {
  it("strips headings", () => {
    expect(excerptFromMarkdown("# Title\n\nBody text")).toBe(
      "Title Body text",
    );
  });

  it("strips bold and italic emphasis, keeping the text", () => {
    expect(excerptFromMarkdown("This is **bold** and *italic* text")).toBe(
      "This is bold and italic text",
    );
  });

  it("strips inline code backticks", () => {
    expect(excerptFromMarkdown("Run `npm test` to check")).toBe(
      "Run npm test to check",
    );
  });

  it("keeps link text but drops the URL", () => {
    expect(excerptFromMarkdown("See [the post](https://example.com/x)")).toBe(
      "See the post",
    );
  });

  it("keeps link text for this app's custom photo: scheme links", () => {
    expect(excerptFromMarkdown("Check out [this shot](photo:2)")).toBe(
      "Check out this shot",
    );
  });

  it("drops images entirely, including their alt text", () => {
    expect(excerptFromMarkdown("Before ![a cat](photo:1) after")).toBe(
      "Before after",
    );
  });

  it("strips blockquote and list markers", () => {
    expect(
      excerptFromMarkdown("> quoted line\n- item one\n1. item two"),
    ).toBe("quoted line item one item two");
  });

  it("collapses multiple blank lines and extra whitespace", () => {
    expect(excerptFromMarkdown("para one\n\n\n\npara two")).toBe(
      "para one para two",
    );
  });

  it("returns short text unchanged", () => {
    expect(excerptFromMarkdown("Short body.", 200)).toBe("Short body.");
  });

  it("truncates long text at a word boundary with an ellipsis", () => {
    const body = "word ".repeat(100).trim();
    const result = excerptFromMarkdown(body, 20);
    expect(result.length).toBeLessThanOrEqual(21);
    expect(result.endsWith("…")).toBe(true);
    expect(result.endsWith(" …")).toBe(false);
  });

  it("does not cut a word in half when truncating", () => {
    const result = excerptFromMarkdown(
      "The quick brown fox jumps over the lazy dog",
      12,
    );
    expect(result).toBe("The quick…");
  });
});
