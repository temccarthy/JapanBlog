import { describe, expect, it } from "vitest";
import { groupComments, resolveParentId, type Comment } from "@/lib/group-comments";

function makeComment(overrides: Partial<Comment> & { id: string }): Comment {
  return {
    postId: "post-1",
    parentId: null,
    authorName: "Someone",
    body: "hello",
    createdAt: new Date(),
    deletedAt: null,
    byAuthor: false,
    readAt: null,
    ...overrides,
  };
}

describe("groupComments", () => {
  it("keeps top-level comments in order with no replies", () => {
    const flat = [makeComment({ id: "a" }), makeComment({ id: "b" })];
    const grouped = groupComments(flat);
    expect(grouped.map((c) => c.id)).toEqual(["a", "b"]);
    expect(grouped[0].replies).toEqual([]);
    expect(grouped[1].replies).toEqual([]);
  });

  it("attaches replies to their top-level parent in createdAt order", () => {
    const flat = [
      makeComment({ id: "a" }),
      makeComment({ id: "reply-1", parentId: "a" }),
      makeComment({ id: "reply-2", parentId: "a" }),
    ];
    const grouped = groupComments(flat);
    expect(grouped).toHaveLength(1);
    expect(grouped[0].replies.map((r) => r.id)).toEqual(["reply-1", "reply-2"]);
  });

  it("gives an unreplied top-level comment an empty replies array", () => {
    const grouped = groupComments([makeComment({ id: "solo" })]);
    expect(grouped[0].replies).toEqual([]);
  });
});

describe("resolveParentId", () => {
  const topLevel = makeComment({ id: "top" });
  const reply = makeComment({ id: "reply", parentId: "top" });
  const all = [topLevel, reply];

  it("returns null for a new top-level comment", () => {
    expect(resolveParentId(null, all)).toBeNull();
  });

  it("keeps the parent unchanged when replying to a top-level comment", () => {
    expect(resolveParentId("top", all)).toBe("top");
  });

  it("flattens a reply-to-a-reply to the reply's own parent", () => {
    expect(resolveParentId("reply", all)).toBe("top");
  });

  it("passes through an id it can't find (left to the DB/caller to reject)", () => {
    expect(resolveParentId("missing", all)).toBe("missing");
  });
});
