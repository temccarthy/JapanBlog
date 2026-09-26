import { describe, expect, it } from "vitest";
import { resolvePhotoLink } from "@/lib/photo-link";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("resolvePhotoLink", () => {
  it("ignores ordinary links", () => {
    expect(resolvePhotoLink("https://example.com", [])).toEqual({ kind: "not-photo-link" });
    expect(resolvePhotoLink(undefined, [])).toEqual({ kind: "not-photo-link" });
  });

  it("finds a media item by id, wherever it now sits", () => {
    expect(resolvePhotoLink(`photo:${B}`, [{ id: A }, { id: B }])).toEqual({
      kind: "found",
      index: 1,
    });
    // Same link after B was dragged to the front.
    expect(resolvePhotoLink(`photo:${B}`, [{ id: B }, { id: A }])).toEqual({
      kind: "found",
      index: 0,
    });
  });

  it("flags an id that is no longer attached", () => {
    expect(resolvePhotoLink(`photo:${B}`, [{ id: A }]).kind).toBe("missing");
  });

  it("still resolves legacy positional links", () => {
    expect(resolvePhotoLink("photo:2", [{ id: A }, { id: B }])).toEqual({
      kind: "found",
      index: 1,
    });
    expect(resolvePhotoLink("photo:3", [{ id: A }, { id: B }]).kind).toBe("missing");
    expect(resolvePhotoLink("photo:0", [{ id: A }]).kind).toBe("missing");
  });
});
