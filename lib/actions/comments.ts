"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { comments, posts } from "@/lib/db/schema";
import { getSession } from "@/lib/session";
import { requireAuthor } from "@/lib/require-author";
import { sanitizeCommentInput } from "@/lib/sanitize-comment";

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

  await db.insert(comments).values({
    postId,
    authorName: result.value.authorName,
    body: result.value.body,
  });

  revalidatePath(`/posts/${postId}`);
  return {};
}

export async function deleteComment(commentId: string, postId: string) {
  await requireAuthor();

  await db.delete(comments).where(eq(comments.id, commentId));

  revalidatePath(`/posts/${postId}`);
}
