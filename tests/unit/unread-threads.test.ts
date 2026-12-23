import { describe, expect, it } from "vitest";
import { buildUnreadThreads } from "@/lib/unread-threads";
import type { Comment } from "@/lib/group-comments";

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

const contents = new Map([
  ["post-1", { title: "First Post", kind: "post" as const }],
  ["post-2", { title: "Second Post", kind: "post" as const }],
  ["gallery-1", { title: "Harbour", kind: "gallery" as const }],
]);

describe("buildUnreadThreads", () => {
  it("returns nothing when every comment is read", () => {
    const byPost = new Map([
      ["post-1", [makeComment({ id: "a", readAt: new Date() })]],
    ]);
    expect(buildUnreadThreads(byPost, contents)).toEqual([]);
  });

  it("surfaces an unread top-level comment", () => {
    const byPost = new Map([["post-1", [makeComment({ id: "a" })]]]);
    const threads = buildUnreadThreads(byPost, contents);
    expect(threads).toHaveLength(1);
    expect(threads[0]).toMatchObject({
      postId: "post-1",
      postTitle: "First Post",
      path: "/posts/post-1",
      topLevelId: "a",
    });
    expect(threads[0].items.map((i) => i.id)).toEqual(["a"]);
  });

  it("surfaces an unread reply under an otherwise-read top-level comment", () => {
    const byPost = new Map([
      [
        "post-1",
        [
          makeComment({ id: "a", readAt: new Date() }),
          makeComment({ id: "reply-1", parentId: "a" }),
        ],
      ],
    ]);
    const threads = buildUnreadThreads(byPost, contents);
    expect(threads).toHaveLength(1);
    expect(threads[0].topLevelId).toBe("a");
    expect(threads[0].items.map((i) => i.id)).toEqual(["reply-1"]);
  });

  it("includes both an unread top-level comment and its unread reply in one thread", () => {
    const byPost = new Map([
      [
        "post-1",
        [
          makeComment({ id: "a" }),
          makeComment({ id: "reply-1", parentId: "a" }),
        ],
      ],
    ]);
    const threads = buildUnreadThreads(byPost, contents);
    expect(threads).toHaveLength(1);
    expect(threads[0].items.map((i) => i.id)).toEqual(["a", "reply-1"]);
  });

  it("excludes deleted and author-authored-but-unread-flagged rows", () => {
    const byPost = new Map([
      [
        "post-1",
        [
          makeComment({ id: "a", deletedAt: new Date() }),
          makeComment({ id: "b", byAuthor: true, readAt: null }),
        ],
      ],
    ]);
    expect(buildUnreadThreads(byPost, contents)).toEqual([]);
  });

  it("keeps threads from different posts separate", () => {
    const byPost = new Map([
      ["post-1", [makeComment({ id: "a" })]],
      ["post-2", [makeComment({ id: "b", postId: "post-2" })]],
    ]);
    const threads = buildUnreadThreads(byPost, contents);
    expect(threads.map((t) => t.postId).sort()).toEqual(["post-1", "post-2"]);
  });

  it("points a gallery's thread at the gallery", () => {
    const byPost = new Map([
      ["gallery-1", [makeComment({ id: "a", postId: "gallery-1" })]],
    ]);
    expect(buildUnreadThreads(byPost, contents)[0].path).toBe("/galleries/gallery-1");
  });
});
