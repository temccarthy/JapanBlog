import { and, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { comments, posts } from "@/lib/db/schema";
import { toContentKind } from "@/lib/content-kind";
import { buildUnreadThreads, type UnreadThread } from "@/lib/unread-threads";
import type { Comment } from "@/lib/group-comments";

export type { UnreadThread, UnreadThreadItem } from "@/lib/unread-threads";

// Groups every unread comment/reply into per-thread buckets for the
// author's notification bell (009-comment-notifications/plan.md §2).
export async function getUnreadCommentThreads(): Promise<UnreadThread[]> {
  const unread = await db
    .select({ postId: comments.postId })
    .from(comments)
    .where(and(isNull(comments.readAt), isNull(comments.deletedAt)));

  const postIds = [...new Set(unread.map((row) => row.postId))];
  if (postIds.length === 0) return [];

  const [affectedPosts, allComments] = await Promise.all([
    db
      .select({ id: posts.id, title: posts.title, kind: posts.kind })
      .from(posts)
      .where(inArray(posts.id, postIds)),
    db.select().from(comments).where(inArray(comments.postId, postIds)),
  ]);

  const contentByPostId = new Map(
    affectedPosts.map((p) => [p.id, { title: p.title, kind: toContentKind(p.kind) }]),
  );
  const commentsByPostId = new Map<string, Comment[]>();
  for (const comment of allComments) {
    const list = commentsByPostId.get(comment.postId) ?? [];
    list.push(comment);
    commentsByPostId.set(comment.postId, list);
  }

  return buildUnreadThreads(commentsByPostId, contentByPostId);
}
