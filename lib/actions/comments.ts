"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { comments, posts } from "@/lib/db/schema";
import { getSession } from "@/lib/session";
import { requireAuthor } from "@/lib/require-author";
import { sanitizeCommentInput } from "@/lib/sanitize-comment";
import { resolveParentId } from "@/lib/group-comments";

export interface CommentFormState {
  error?: string;
}

// Any authenticated session (reader or author) can comment — comments
// aren't an author-only capability. Re-checks the target post is published
// rather than trusting the caller: a reader can't reach an unpublished
// post's page to find the form at all (posts/[id]/page.tsx 404s them), and
// the author's own preview of a draft doesn't render the form (see
// Comments.tsx) — so a published-only post here means no real UI path can
// ever produce a comment on a draft, only a hand-crafted request could.
export async function createComment(
  postId: string,
  _prevState: CommentFormState,
  formData: FormData,
): Promise<CommentFormState> {
  const session = await getSession();
  if (!session.role) {
    return { error: "You must be signed in to comment." };
  }

  const [post] = await db
    .select({ publishedAt: posts.publishedAt })
    .from(posts)
    .where(eq(posts.id, postId));
  if (!post || post.publishedAt === null) {
    return { error: "This post isn't available for comments." };
  }

  const result = sanitizeCommentInput(
    formData.get("authorName"),
    formData.get("body"),
  );
  if (!result.ok) {
    return { error: result.error };
  }

  const rawParentId = formData.get("parentId");
  let parentId: string | null = null;
  if (typeof rawParentId === "string" && rawParentId.length > 0) {
    // Every comment on this post, not just the target — resolveParentId
    // needs the target's own parentId to apply the reply-to-a-reply
    // flattening rule (005-threading/plan.md §2), and this also lets us
    // verify the target actually belongs to this post before trusting it.
    const postComments = await db
      .select()
      .from(comments)
      .where(eq(comments.postId, postId));
    const target = postComments.find((c) => c.id === rawParentId);
    if (!target) {
      return { error: "Can't reply to that comment — it may have been deleted." };
    }
    parentId = resolveParentId(rawParentId, postComments);
  }

  await db.insert(comments).values({
    postId,
    parentId,
    authorName: result.value.authorName,
    body: result.value.body,
    // Stamped from the session, never trusted from the form — see the
    // byAuthor column comment in lib/db/schema.ts.
    byAuthor: session.role === "author",
  });

  revalidatePath(`/posts/${postId}`);
  return {};
}

export async function deleteComment(commentId: string, postId: string) {
  await requireAuthor();

  const [{ replyCount }] = await db
    .select({ replyCount: sql<number>`count(*)` })
    .from(comments)
    .where(eq(comments.parentId, commentId));

  if (Number(replyCount) > 0) {
    // Has replies — soft-delete so they stay attached and visible
    // (005-threading/plan.md §1), instead of a hard DELETE that would
    // either cascade them away (contradicts the spec) or leave them
    // pointing at a parent that no longer exists.
    await db
      .update(comments)
      .set({ deletedAt: new Date() })
      .where(eq(comments.id, commentId));
  } else {
    await db.delete(comments).where(eq(comments.id, commentId));
  }

  revalidatePath(`/posts/${postId}`);
}
