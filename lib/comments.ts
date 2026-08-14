import { asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { comments } from "@/lib/db/schema";

export async function getPostComments(postId: string) {
  return db
    .select()
    .from(comments)
    .where(eq(comments.postId, postId))
    .orderBy(asc(comments.createdAt));
}

// One query for every listed post's comment count, same batched-not-N+1
// shape as lib/posts.ts's getRepresentativePhotosByPost. A soft-deleted
// comment (005-threading) still counts here — it's real content that
// existed, same as how "Comments (N)" on the post page itself counts it.
export async function getCommentCountsByPost(
  postIds: string[],
): Promise<Map<string, number>> {
  if (postIds.length === 0) return new Map();

  const rows = await db
    .select({ postId: comments.postId, count: sql<number>`count(*)` })
    .from(comments)
    .where(inArray(comments.postId, postIds))
    .groupBy(comments.postId);

  return new Map(rows.map((row) => [row.postId, Number(row.count)]));
}

export { sanitizeCommentInput } from "@/lib/sanitize-comment";
