import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { comments, posts, subscriptions } from "@/lib/db/schema";
import { getRepresentativeMediaByPost } from "@/lib/posts";
import { youtubeStillUrl } from "@/lib/youtube";
import { emailPhotoUrl } from "@/lib/media";
import { excerptFromMarkdown } from "@/lib/email-excerpt";
import { getRequestOrigin } from "@/lib/request-origin";
import { sendBatch } from "@/lib/email";
import PostNotificationEmail from "@/lib/emails/PostNotificationEmail";
import { buildUnreadThreads, type UnreadThread } from "@/lib/unread-threads";
import type { Comment } from "@/lib/group-comments";

export type { UnreadThread, UnreadThreadItem } from "@/lib/unread-threads";

// Shared by notifyPostPublished and notifyGalleryPublished
// (010-galleries/plan.md §9) — everything about sending a publish
// notification is identical between the two except the URL and the
// excerpt/description text, both passed in by the caller.
async function sendPublishNotifications(
  id: string,
  title: string,
  excerpt: string,
  url: string,
  kind: "post" | "gallery",
): Promise<void> {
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

  const { mediaByPost } = await getRepresentativeMediaByPost([id]);
  const media = mediaByPost.get(id);
  // Direct i.ytimg.com URL, not the gated proxy — an email client has no
  // session for the proxy to check, and fetching a remote image is
  // already a third-party fetch the reader opted into by opening the
  // email (012-video-support/plan.md §2's deliberate exception). An
  // external image likewise links its source URL (016-external-images §2).
  const photoUrl =
    media?.type === "photo"
      ? emailPhotoUrl(media)
      : media?.type === "video"
        ? youtubeStillUrl(media.youtubeId)
        : undefined;
  const origin = await getRequestOrigin();
  const noun = kind === "gallery" ? "gallery" : "post";

  await sendBatch(
    recipients.map((recipient) => {
      const manageUrl = `${origin}/subscriptions/manage?token=${recipient.managementToken}`;
      return {
        to: recipient.email,
        subject: `${title} — a new ${noun} from Tim goes to Japan`,
        react: PostNotificationEmail({
          postTitle: title,
          excerpt,
          postUrl: url,
          manageUrl,
          photoUrl,
          kind,
        }),
        manageUrl,
      };
    }),
  );
}

// Called once per post, right after the atomic notifiedAt claim in
// lib/actions/content.ts's publishContent/saveOrPublishContent
// (003-subscriptions/plan.md §5) — never called directly from anywhere
// else, since that claim is what guarantees this only runs once per post.
export async function notifyPostPublished(postId: string): Promise<void> {
  const [post] = await db
    .select({ title: posts.title, body: posts.body })
    .from(posts)
    .where(eq(posts.id, postId));
  if (!post) return;

  const origin = await getRequestOrigin();
  await sendPublishNotifications(
    postId,
    post.title,
    excerptFromMarkdown(post.body),
    `${origin}/posts/${postId}`,
    "post",
  );
}

// Same call-site guarantee as notifyPostPublished (the atomic notifiedAt
// claim in content.ts), for a gallery. Uses the gallery's description
// (stored in the same `body` column, plan §1a) as-is — it's already short
// by construction (spec §7), so there's no excerptFromMarkdown-style
// truncation to apply.
export async function notifyGalleryPublished(galleryId: string): Promise<void> {
  const [gallery] = await db
    .select({ title: posts.title, body: posts.body })
    .from(posts)
    .where(eq(posts.id, galleryId));
  if (!gallery) return;

  const origin = await getRequestOrigin();
  await sendPublishNotifications(
    galleryId,
    gallery.title,
    gallery.body,
    `${origin}/galleries/${galleryId}`,
    "gallery",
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
