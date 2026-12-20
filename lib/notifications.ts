import { and, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { comments, posts, subscriptions } from "@/lib/db/schema";
import { getRepresentativeMediaByPost } from "@/lib/posts";
import { youtubeStillUrl } from "@/lib/youtube";
import { emailPhotoUrl } from "@/lib/media";
import { excerptFromMarkdown } from "@/lib/email-excerpt";
import { getRequestOrigin } from "@/lib/request-origin";
import { sendBatch } from "@/lib/email";
import { publishSubject } from "@/lib/publish-subject";
import PostNotificationEmail from "@/lib/emails/PostNotificationEmail";
import { buildUnreadThreads, type UnreadThread } from "@/lib/unread-threads";
import type { Comment } from "@/lib/group-comments";

export type { UnreadThread, UnreadThreadItem } from "@/lib/unread-threads";

export interface PublishContent {
  id: string;
  kind: "post" | "gallery";
  title: string;
  excerpt: string;
  url: string;
}

// The one place a post or gallery row turns into what its publish email
// says (010-galleries/plan.md §9): a post's excerpt is cut from its
// Markdown, a gallery's description (stored in the same `body` column) is
// already short by construction (010-galleries spec §7), so it's used as-is.
function toPublishContent(
  row: { id: string; kind: string; title: string; body: string },
  origin: string,
): PublishContent {
  if (row.kind === "gallery") {
    return {
      id: row.id,
      kind: "gallery",
      title: row.title,
      excerpt: row.body,
      url: `${origin}/galleries/${row.id}`,
    };
  }
  return {
    id: row.id,
    kind: "post",
    title: row.title,
    excerpt: excerptFromMarkdown(row.body),
    url: `${origin}/posts/${row.id}`,
  };
}

async function loadPublishContent(
  id: string,
  kind: "post" | "gallery",
): Promise<PublishContent | null> {
  const [row] = await db
    .select({ title: posts.title, body: posts.body })
    .from(posts)
    .where(eq(posts.id, id));
  if (!row) return null;
  return toPublishContent({ id, kind, ...row }, await getRequestOrigin());
}

// The newest published post or gallery, or null if nothing is published —
// what a test email (021-test-emails/plan.md §1) sends a stand-in for.
export async function getLatestPublishedContent(): Promise<PublishContent | null> {
  const [row] = await db
    .select({
      id: posts.id,
      kind: posts.kind,
      title: posts.title,
      body: posts.body,
    })
    .from(posts)
    .where(isNotNull(posts.publishedAt))
    .orderBy(desc(posts.publishedAt))
    .limit(1);
  if (!row) return null;
  return toPublishContent(row, await getRequestOrigin());
}

// Direct i.ytimg.com URL, not the gated proxy — an email client has no
// session for the proxy to check, and fetching a remote image is already a
// third-party fetch the reader opted into by opening the email
// (012-video-support/plan.md §2's deliberate exception). An external image
// likewise links its source URL (016-external-images §2).
export async function getPublishPhotoUrl(
  id: string,
): Promise<string | undefined> {
  const { mediaByPost } = await getRepresentativeMediaByPost([id]);
  const media = mediaByPost.get(id);
  return media?.type === "photo"
    ? emailPhotoUrl(media)
    : media?.type === "video"
      ? youtubeStillUrl(media.youtubeId)
      : undefined;
}

// The email for one subscriber — used by the real publish send and by the
// admin's test send, so a test can't drift from the real template, subject
// or management link (021-test-emails/plan.md §1).
export function buildPublishEmail(
  content: PublishContent,
  photoUrl: string | undefined,
  recipient: { email: string; managementToken: string },
  origin: string,
  options: { test?: boolean } = {},
) {
  const manageUrl = `${origin}/subscriptions/manage?token=${recipient.managementToken}`;
  return {
    to: recipient.email,
    subject: publishSubject(content, options.test),
    react: PostNotificationEmail({
      postTitle: content.title,
      excerpt: content.excerpt,
      postUrl: content.url,
      manageUrl,
      photoUrl,
      kind: content.kind,
    }),
    manageUrl,
  };
}

// Shared by notifyPostPublished and notifyGalleryPublished: everything
// about sending a publish notification is identical between the two.
async function sendPublishNotifications(content: PublishContent): Promise<void> {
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

  const photoUrl = await getPublishPhotoUrl(content.id);
  const origin = await getRequestOrigin();
  await sendBatch(
    recipients.map((recipient) =>
      buildPublishEmail(content, photoUrl, recipient, origin),
    ),
  );
}

// Called once per post, right after the atomic notifiedAt claim in
// lib/actions/content.ts's publishContent/saveOrPublishContent
// (003-subscriptions/plan.md §5) — never called directly from anywhere
// else, since that claim is what guarantees this only runs once per post.
export async function notifyPostPublished(postId: string): Promise<void> {
  const content = await loadPublishContent(postId, "post");
  if (content) await sendPublishNotifications(content);
}

// Same call-site guarantee as notifyPostPublished (the atomic notifiedAt
// claim in content.ts), for a gallery.
export async function notifyGalleryPublished(galleryId: string): Promise<void> {
  const content = await loadPublishContent(galleryId, "gallery");
  if (content) await sendPublishNotifications(content);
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
