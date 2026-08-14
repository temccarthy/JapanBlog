import type { InferSelectModel } from "drizzle-orm";
import type { comments } from "@/lib/db/schema";

// Type-only import from lib/db/schema — schema.ts doesn't touch lib/db's
// DATABASE_URL check, so this file stays importable in a unit test without
// a live DB, same reasoning as lib/sanitize-comment.ts's split from
// lib/comments.ts.
export type Comment = InferSelectModel<typeof comments>;

export interface CommentWithReplies extends Comment {
  replies: Comment[];
}

// Groups a flat, createdAt-ordered comment list into top-level comments
// with their replies attached — one level deep only, per
// 005-threading/plan.md §2's nesting cap, so this never needs to recurse.
export function groupComments(flatComments: Comment[]): CommentWithReplies[] {
  const topLevel: CommentWithReplies[] = [];
  const byId = new Map<string, CommentWithReplies>();

  for (const comment of flatComments) {
    if (comment.parentId === null) {
      const withReplies: CommentWithReplies = { ...comment, replies: [] };
      topLevel.push(withReplies);
      byId.set(comment.id, withReplies);
    }
  }
  for (const comment of flatComments) {
    if (comment.parentId !== null) {
      byId.get(comment.parentId)?.replies.push(comment);
    }
  }

  return topLevel;
}

// Resolves where a new comment should actually attach: replying to a
// top-level comment (or posting a new top-level comment, requestedParentId
// null) is unchanged, but replying to a reply flattens to that reply's own
// parent instead of nesting a second level deep (005-threading/plan.md §2).
export function resolveParentId(
  requestedParentId: string | null,
  allComments: Comment[],
): string | null {
  if (requestedParentId === null) return null;

  const target = allComments.find((c) => c.id === requestedParentId);
  if (!target) return requestedParentId;

  return target.parentId === null ? target.id : target.parentId;
}
