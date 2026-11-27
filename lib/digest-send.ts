import { and, eq, gt, isNotNull, isNull, lte, or } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  comments,
  notificationSettings,
  posts,
  subscriptions,
} from "@/lib/db/schema";
import { getOrCreateSettings } from "@/lib/notification-settings";
import { isDigestDue, minElapsedMsForCadence } from "@/lib/digest-schedule";
import { getRepresentativeMediaByPost } from "@/lib/posts";
import { youtubeStillUrl } from "@/lib/youtube";
import { emailPhotoUrl } from "@/lib/media";
import { excerptFromMarkdown } from "@/lib/email-excerpt";
import { getRequestOrigin } from "@/lib/request-origin";
import { sendBatch, sendOne } from "@/lib/email";
import PostDigestEmail from "@/lib/emails/PostDigestEmail";
import CommentDigestEmail from "@/lib/emails/CommentDigestEmail";

// Atomically claims the reader digest window — guarded on the same
// elapsed threshold isDigestDue checks in JS, so a retried or overlapping
// cron invocation can't send the same digest twice (plan §6, same
// check-and-claim shape as the publish-notification and comment
// rate-limit fixes). Day-of-week doesn't need to be re-checked here: it
// can't change between the isDigestDue call and this claim landing a
// moment later in the same request.
async function claimReaderDigestWindow(now: Date): Promise<boolean> {
  const cutoff = new Date(now.getTime() - minElapsedMsForCadence("weekly"));
  const result = await db
    .update(notificationSettings)
    .set({ lastReaderDigestSentAt: now })
    .where(
      and(
        eq(notificationSettings.id, 1),
        or(
          isNull(notificationSettings.lastReaderDigestSentAt),
          lte(notificationSettings.lastReaderDigestSentAt, cutoff),
        ),
      ),
    )
    .returning({ id: notificationSettings.id });
  return result.length > 0;
}

async function claimCommentDigestWindow(
  now: Date,
  cadence: "daily" | "weekly",
): Promise<boolean> {
  const cutoff = new Date(now.getTime() - minElapsedMsForCadence(cadence));
  const result = await db
    .update(notificationSettings)
    .set({ lastCommentDigestSentAt: now })
    .where(
      and(
        eq(notificationSettings.id, 1),
        or(
          isNull(notificationSettings.lastCommentDigestSentAt),
          lte(notificationSettings.lastCommentDigestSentAt, cutoff),
        ),
      ),
    )
    .returning({ id: notificationSettings.id });
  return result.length > 0;
}

export async function runReaderDigestIfDue(now: Date): Promise<void> {
  const settings = await getOrCreateSettings();
  const due = isDigestDue({
    cadence: "weekly",
    configuredDay: settings.readerDigestDay,
    lastSentAt: settings.lastReaderDigestSentAt,
    now,
  });
  if (!due) return;

  const previousSentAt = settings.lastReaderDigestSentAt;
  const claimed = await claimReaderDigestWindow(now);
  if (!claimed) return; // lost the race to a concurrent invocation

  // A null previous send means this is the digest's first-ever run —
  // reporting on every historical post ever published would be a
  // surprise flood, not a "what's new this week" email, so this run just
  // establishes the baseline (since = now) rather than backfilling.
  const since = previousSentAt ?? now;
  const recentPosts = await db
    .select({ id: posts.id, title: posts.title, body: posts.body })
    .from(posts)
    .where(
      and(
        gt(posts.publishedAt, since),
        eq(posts.skipNotification, false),
        isNotNull(posts.publishedAt),
        // A scheduled item that was moved back to drafts gets a fresh
        // publishedAt, which lands in this window even though weekly
        // subscribers already heard about it. Only include it if its first
        // publish was also inside the window (013-scheduled-posts/plan.md §6).
        or(
          isNull(posts.originalPublishedAt),
          gt(posts.originalPublishedAt, since),
        ),
      ),
    );
  if (recentPosts.length === 0) return;

  const recipients = await db
    .select({
      email: subscriptions.email,
      managementToken: subscriptions.managementToken,
    })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.frequency, "weekly"),
        isNotNull(subscriptions.confirmedAt),
      ),
    );
  if (recipients.length === 0) return;

  const { mediaByPost } = await getRepresentativeMediaByPost(
    recentPosts.map((post) => post.id),
  );
  const origin = await getRequestOrigin();
  const digestPosts = recentPosts.map((post) => {
    const media = mediaByPost.get(post.id);
    const photoUrl =
      media?.type === "photo"
        ? emailPhotoUrl(media)
        : media?.type === "video"
          ? youtubeStillUrl(media.youtubeId)
          : undefined;
    return {
      title: post.title,
      excerpt: excerptFromMarkdown(post.body),
      url: `${origin}/posts/${post.id}`,
      photoUrl,
    };
  });

  await sendBatch(
    recipients.map((recipient) => {
      const manageUrl = `${origin}/subscriptions/manage?token=${recipient.managementToken}`;
      const postWord = digestPosts.length === 1 ? "post" : "posts";
      return {
        to: recipient.email,
        subject: `${digestPosts.length} new ${postWord} this week from Tim goes to Japan`,
        react: PostDigestEmail({ posts: digestPosts, manageUrl }),
        manageUrl,
      };
    }),
  );
}

export async function runAuthorCommentDigestIfDue(now: Date): Promise<void> {
  const settings = await getOrCreateSettings();
  if (
    settings.commentFrequency !== "daily" &&
    settings.commentFrequency !== "weekly"
  ) {
    return;
  }
  const cadence = settings.commentFrequency;

  const due = isDigestDue({
    cadence,
    configuredDay: settings.commentDigestDay ?? undefined,
    lastSentAt: settings.lastCommentDigestSentAt,
    now,
  });
  if (!due) return;

  const previousSentAt = settings.lastCommentDigestSentAt;
  const claimed = await claimCommentDigestWindow(now, cadence);
  if (!claimed) return;

  const since = previousSentAt ?? now;
  const recentComments = await db
    .select({
      id: comments.id,
      postId: comments.postId,
      authorName: comments.authorName,
      body: comments.body,
      postTitle: posts.title,
    })
    .from(comments)
    .innerJoin(posts, eq(comments.postId, posts.id))
    .where(and(gt(comments.createdAt, since), isNull(comments.deletedAt)));
  if (recentComments.length === 0) return;

  const origin = await getRequestOrigin();
  const digestComments = recentComments.map((comment) => ({
    postTitle: comment.postTitle,
    authorName: comment.authorName,
    body: comment.body,
    url: `${origin}/posts/${comment.postId}`,
  }));

  const commentWord = digestComments.length === 1 ? "comment" : "comments";
  await sendOne({
    to: process.env.AUTHOR_EMAIL ?? "",
    subject: `${digestComments.length} new ${commentWord} on Tim goes to Japan`,
    react: CommentDigestEmail({ comments: digestComments }),
  });
}
