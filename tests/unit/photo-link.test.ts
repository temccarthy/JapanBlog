import { describe, expect, it } from "vitest";
import { linkedCaptions, remapPhotoLinks, resolvePhotoLink } from "@/lib/photo-link";

const media = [{ id: "a" }, { id: "b" }];

describe("resolvePhotoLink", () => {
  it("ignores ordinary links", () => {
    expect(resolvePhotoLink("https://example.com", [])).toEqual({ kind: "not-photo-link" });
    expect(resolvePhotoLink(undefined, [])).toEqual({ kind: "not-photo-link" });
  });

  it("resolves a 1-based position", () => {
    expect(resolvePhotoLink("photo:2", media)).toEqual({ kind: "found", index: 1 });
  });

  it("flags a position that doesn't exist", () => {
    expect(resolvePhotoLink("photo:3", media).kind).toBe("missing");
    expect(resolvePhotoLink("photo:0", media).kind).toBe("missing");
  });

  it("no longer understands id-based links", () => {
    expect(resolvePhotoLink("photo:11111111-1111-4111-8111-111111111111", media)).toEqual({
      kind: "not-photo-link",
    });
  });
});

describe("linkedCaptions", () => {
  const body = "[Beach](photo:2) and [Ferry](photo:1), again [Beach 2](photo:2). ![x](photo:2)";

  it("lists the captions linking to a position", () => {
    expect(linkedCaptions(body, 2)).toEqual(["Beach", "Beach 2"]);
    expect(linkedCaptions(body, 1)).toEqual(["Ferry"]);
    expect(linkedCaptions(body, 3)).toEqual([]);
  });
});

describe("remapPhotoLinks", () => {
  it("follows a photo that was moved", () => {
    const result = remapPhotoLinks(
      "[A](photo:1) [B](photo:2) [C](photo:3)",
      ["a", "b", "c"],
      ["c", "a", "b"],
    );
    expect(result).toEqual({ body: "[A](photo:2) [B](photo:3) [C](photo:1)", unlinked: [] });
  });

  it("shifts later links down when an unlinked photo is removed", () => {
    const result = remapPhotoLinks("[B](photo:2) [C](photo:3)", ["a", "b", "c"], ["b", "c"]);
    expect(result).toEqual({ body: "[B](photo:1) [C](photo:2)", unlinked: [] });
  });

  it("turns a link to a removed photo into plain text and reports it", () => {
    const result = remapPhotoLinks(
      "See [the ferry](photo:2), then [beach](photo:3).",
      ["a", "b", "c"],
      ["a", "c"],
    );
    expect(result).toEqual({
      body: "See the ferry, then [beach](photo:2).",
      unlinked: ["the ferry"],
    });
  });

  it("changes nothing when media is only appended", () => {
    const body = "[A](photo:1)";
    expect(remapPhotoLinks(body, ["a"], ["a", "b"])).toEqual({ body, unlinked: [] });
  });

  it("leaves links that were already out of range alone", () => {
    const body = "[oops](photo:9)";
    expect(remapPhotoLinks(body, ["a", "b"], ["b", "a"])).toEqual({ body, unlinked: [] });
  });

  it("puts a removed photo's links back in place when it returns", () => {
    // Rollback of a failed delete: b comes back at its old position.
    const result = remapPhotoLinks("[C](photo:2)", ["a", "c"], ["a", "b", "c"]);
    expect(result.body).toBe("[C](photo:3)");
  });
});
