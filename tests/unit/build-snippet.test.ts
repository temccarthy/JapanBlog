import { describe, expect, it } from "vitest";
import { buildSnippet } from "@/lib/timeline";

describe("buildSnippet", () => {
  it("returns null when the query isn't present", () => {
    expect(buildSnippet("Climbed Mt. Unzen today.", "kyoto")).toBeNull();
  });

  it("returns null for an empty query", () => {
    expect(buildSnippet("Climbed Mt. Unzen today.", "")).toBeNull();
  });

  it("returns null when the query only matches inside stripped Markdown syntax", () => {
    // The literal characters "# " only exist as heading syntax here, and
    // get stripped before matching — so searching for it should find
    // nothing rather than falsely matching stripped-away syntax.
    expect(buildSnippet("# Section header\n\nBody text.", "# section")).toBeNull();
  });

  it("matches case-insensitively", () => {
    const snippet = buildSnippet("We visited Kyoto in the spring.", "KYOTO");
    expect(snippet).toContain("Kyoto");
  });

  it("has no leading ellipsis when the match is at the very start", () => {
    const snippet = buildSnippet("Kyoto was beautiful this time of year.", "Kyoto");
    expect(snippet).not.toMatch(/^…/);
    expect(snippet).toContain("Kyoto");
  });

  it("has no trailing ellipsis when the match is at the very end", () => {
    const snippet = buildSnippet("This whole trip was about Kyoto", "Kyoto");
    expect(snippet).not.toMatch(/…$/);
  });

  it("adds ellipsis on both sides when the match is in the middle of a long body", () => {
    const body = `${"a".repeat(200)} Kyoto ${"b".repeat(200)}`;
    const snippet = buildSnippet(body, "Kyoto");
    expect(snippet).toMatch(/^…/);
    expect(snippet).toMatch(/…$/);
    expect(snippet).toContain("Kyoto");
  });

  it("keeps a surrogate-pair emoji intact at the window boundary", () => {
    const filler = "x".repeat(50);
    const body = `${filler}🍜 Kyoto ramen was incredible`;
    const snippet = buildSnippet(body, "Kyoto")!;
    // A naive UTF-16 slice could split the emoji into an unpaired
    // surrogate; Array.from-based slicing keeps it as one code point.
    expect(snippet).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
    expect(snippet).not.toMatch(/(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
  });

  it("strips Markdown emphasis/heading/list/link syntax from the excerpt", () => {
    const snippet = buildSnippet(
      "- We saw **Kyoto** and [Nara](https://example.com) too.",
      "Kyoto",
    );
    expect(snippet).not.toContain("**");
    expect(snippet).not.toContain("[Nara]");
    expect(snippet).toContain("Nara");
  });
});
