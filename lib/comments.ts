import { asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { comments } from "@/lib/db/schema";

export async function getPostComments(postId: string) {
  return db
    .select()
    .from(comments)
    .where(eq(comments.postId, postId))
    .orderBy(asc(comments.createdAt));
}

export { sanitizeCommentInput } from "@/lib/sanitize-comment";
