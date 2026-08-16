import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { comments, posts, subscriptions } from "@/lib/db/schema";
import { getRepresentativePhotosByPost } from "@/lib/posts";
import { excerptFromMarkdown } from "@/lib/email-excerpt";
import { getRequestOrigin } from "@/lib/request-origin";
import { sendBatch } from "@/lib/email";
import PostNotificationEmail from "@/lib/emails/PostNotificationEmail";
import { buildUnreadThreads, type UnreadThread } from "@/lib/unread-threads";
import type { Comment } from "@/lib/group-comments";

export type { UnreadThread, UnreadThreadItem } from "@/lib/unread-threads";

// Called once per post, right after the atomic notifiedAt claim in
// publishPost/saveOrPublishPost (003-subscriptions/plan.md §5) — never
// called directly from anywhere else, since that claim is what guarantees
// this only runs once per post.
export async function notifyPostPublished(postId: string): Promise<void> {
  const [post] = await db
    .select({ title: posts.title, body: posts.body })
    .from(posts)
    .where(eq(posts.id, postId));
  if (!post) return;

  const recipients = await db
    .select({
      email: subscriptions.email,
      managementToken: subscriptions.managementToken,
    })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.frequency, "immediate"),
        isNotNull(subscriptions.confirmedAt),
      ),
    );
  if (recipients.length === 0) return;

  const { photoByPost } = await getRepresentativePhotosByPost([postId]);
  const photo = photoByPost.get(postId);
  const photoUrl = photo?.thumbUrl ?? photo?.blobUrl;
  const excerpt = excerptFromMarkdown(post.body);
  const origin = await getRequestOrigin();
  const postUrl = `${origin}/posts/${postId}`;

  await sendBatch(
    recipients.map((recipient) => {
      const manageUrl = `${origin}/subscriptions/manage?token=${recipient.managementToken}`;
      return {
        to: recipient.email,
        subject: `${post.title} — a new post from Tim goes to Japan`,
        react: PostNotificationEmail({
          postTitle: post.title,
          excerpt,
          postUrl,
          manageUrl,
          photoUrl,
        }),
        manageUrl,
      };
    }),
  );
}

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
      .select({ id: posts.id, title: posts.title })
      .from(posts)
      .where(inArray(posts.id, postIds)),
    db.select().from(comments).where(inArray(comments.postId, postIds)),
  ]);

  const titleByPostId = new Map(affectedPosts.map((p) => [p.id, p.title]));
  const commentsByPostId = new Map<string, Comment[]>();
  for (const comment of allComments) {
    const list = commentsByPostId.get(comment.postId) ?? [];
    list.push(comment);
    commentsByPostId.set(comment.postId, list);
  }

  return buildUnreadThreads(commentsByPostId, titleByPostId);
}
