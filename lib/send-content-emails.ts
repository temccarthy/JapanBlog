import { and, desc, eq, gt, isNotNull, isNull, lte, or } from "drizzle-orm";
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
import { getRequestOrigin } from "@/lib/request-origin";
import { sendBatch, sendOne } from "@/lib/email";
import {
  buildNewPostEmail,
  buildReplyDigest,
  buildReplyEmail,
  buildWeeklyDigest,
  summarizeContent,
  type EmailRecipient,
  type ReplyForEmail,
} from "@/lib/content-emails";

// Who gets each email about a post, gallery or reply, and when. What the
// emails say is lib/content-emails.ts. A plain module with no author check
// of its own: never re-export it through a "use server" file.

function recipients(frequency: "immediate" | "weekly"): Promise<EmailRecipient[]> {
  return db
    .select({
      email: subscriptions.email,
      managementToken: subscriptions.managementToken,
    })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.frequency, frequency),
        isNotNull(subscriptions.confirmedAt),
      ),
    );
}

function authorEmail(): string {
  return process.env.AUTHOR_EMAIL ?? "";
}

const summaryColumns = {
  id: posts.id,
  kind: posts.kind,
  title: posts.title,
  body: posts.body,
};

async function summarizeOne(
  row: { id: string; kind: string; title: string; body: string },
  origin: string,
) {
  const { mediaByPost } = await getRepresentativeMediaByPost([row.id]);
  return summarizeContent(row, mediaByPost.get(row.id), origin);
}

// Called once per post or gallery, right after the atomic notifiedAt claim
// in lib/content-lifecycle.ts (003-subscriptions/plan.md §5) — never from
// anywhere else, since that claim is what guarantees this runs only once.
export async function sendNewPostEmails(id: string): Promise<void> {
  const [row] = await db.select(summaryColumns).from(posts).where(eq(posts.id, id));
  if (!row) return;
  const readers = await recipients("immediate");
  if (readers.length === 0) return;

  const origin = await getRequestOrigin();
  const content = await summarizeOne(row, origin);
  await sendBatch(readers.map((reader) => buildNewPostEmail(content, reader, origin)));
}

export async function hasPublishedContent(): Promise<boolean> {
  const rows = await db
    .select({ id: posts.id })
    .from(posts)
    .where(isNotNull(posts.publishedAt))
    .limit(1);
  return rows.length > 0;
}

// Re-sends the newest published item's real email to one subscriber
// (021-test-emails/plan.md §1). Through sendBatch, not sendOne, so it
// carries the same List-Unsubscribe headers as the real thing.
export async function sendTestEmail(
  subscriber: EmailRecipient,
): Promise<{ emailId: string } | { error: string }> {
  const [row] = await db
    .select(summaryColumns)
    .from(posts)
    .where(isNotNull(posts.publishedAt))
    .orderBy(desc(posts.publishedAt))
    .limit(1);
  if (!row) return { error: "Publish something first." };

  const origin = await getRequestOrigin();
  const content = await summarizeOne(row, origin);
  const [emailId] = await sendBatch([
    buildNewPostEmail(content, subscriber, origin, { test: true }),
  ]);
  return emailId ? { emailId } : { error: "The email provider didn't confirm the send." };
}

// The author's instant alert, if that's how they've chosen to hear about
// replies.
export async function sendReplyEmail(reply: ReplyForEmail): Promise<void> {
  const settings = await getOrCreateSettings();
  if (settings.commentFrequency !== "instant") return;
  const email = buildReplyEmail(reply, authorEmail(), await getRequestOrigin());
  if (email) await sendOne(email);
}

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

// A digest window is claimed before the send, so overlapping runs can't both
// send it. If the send then fails, the claim is undone, so a later run covers
// the same stretch again. Only this run's own claim is undone.
async function releaseClaimOnFailure(
  field: "lastReaderDigestSentAt" | "lastCommentDigestSentAt",
  claimedAt: Date,
  previous: Date | null,
  send: () => Promise<void>,
): Promise<void> {
  try {
    await send();
  } catch (error) {
    await db
      .update(notificationSettings)
      .set({ [field]: previous })
      .where(and(eq(notificationSettings.id, 1), eq(notificationSettings[field], claimedAt)));
    throw error;
  }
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

  await releaseClaimOnFailure("lastReaderDigestSentAt", now, previousSentAt, () =>
    sendReaderDigest(previousSentAt ?? now),
  );
}

// A null previous send means this is the digest's first-ever run —
// reporting on every historical post ever published would be a surprise
// flood, not a "what's new this week" email, so that run just establishes
// the baseline (since = now) rather than backfilling.
async function sendReaderDigest(since: Date): Promise<void> {
  const recentPosts = await db
    .select(summaryColumns)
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

  const readers = await recipients("weekly");
  if (readers.length === 0) return;

  const { mediaByPost } = await getRepresentativeMediaByPost(
    recentPosts.map((post) => post.id),
  );
  const origin = await getRequestOrigin();
  const items = recentPosts.map((post) =>
    summarizeContent(post, mediaByPost.get(post.id), origin),
  );
  await sendBatch(readers.map((reader) => buildWeeklyDigest(items, reader, origin)));
}

export async function runReplyDigestIfDue(now: Date): Promise<void> {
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

  await releaseClaimOnFailure("lastCommentDigestSentAt", now, previousSentAt, () =>
    sendReplyDigest(previousSentAt ?? now),
  );
}

async function sendReplyDigest(since: Date): Promise<void> {
  const recentReplies = await db
    .select({
      content: { id: posts.id, kind: posts.kind, title: posts.title },
      authorName: comments.authorName,
      body: comments.body,
      byAuthor: comments.byAuthor,
    })
    .from(comments)
    .innerJoin(posts, eq(comments.postId, posts.id))
    .where(and(gt(comments.createdAt, since), isNull(comments.deletedAt)));

  const email = buildReplyDigest(recentReplies, authorEmail(), await getRequestOrigin());
  if (email) await sendOne(email);
}
