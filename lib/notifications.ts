import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { posts, subscriptions } from "@/lib/db/schema";
import { getRepresentativePhotosByPost } from "@/lib/posts";
import { excerptFromMarkdown } from "@/lib/email-excerpt";
import { getRequestOrigin } from "@/lib/request-origin";
import { sendBatch } from "@/lib/email";
import PostNotificationEmail from "@/lib/emails/PostNotificationEmail";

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
  const photoUrl = photoByPost.get(postId)?.blobUrl;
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
