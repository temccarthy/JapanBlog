import { createElement } from "react";
import { publicPath, toContentKind, type ContentKind } from "@/lib/content-kind";
import { excerptFromMarkdown } from "@/lib/email-excerpt";
import { emailPhotoUrl, type MediaItem } from "@/lib/media";
import { youtubeStillUrl } from "@/lib/youtube";
import type { OutgoingEmail } from "@/lib/email";
import CommentDigestEmail from "@/lib/emails/CommentDigestEmail";
import CommentNotificationEmail from "@/lib/emails/CommentNotificationEmail";
import PostDigestEmail from "@/lib/emails/PostDigestEmail";
import PostNotificationEmail from "@/lib/emails/PostNotificationEmail";

// What every email about a post, gallery or reply says. No database and no
// sending, so it can be unit tested; lib/send-content-emails.ts loads the
// rows, picks who gets each email, and sends
// (024-architecture-deepening-2/plan.md Part A).

export interface ContentSummary {
  id: string;
  kind: ContentKind;
  title: string;
  excerpt: string;
  url: string;
  photoUrl?: string;
}

export interface EmailRecipient {
  email: string;
  managementToken: string;
}

export interface ReplyForEmail {
  content: { id: string; kind: string; title: string };
  authorName: string;
  body: string;
  byAuthor: boolean;
}

type SubscriberEmail = OutgoingEmail & { manageUrl: string };

// The one place a post or gallery row turns into what an email says about
// it. A post's excerpt is cut from its Markdown; a gallery's description
// (stored in the same `body` column) is already short by construction
// (010-galleries spec §7), so it's used as it is.
export function summarizeContent(
  row: { id: string; kind: string; title: string; body: string },
  media: MediaItem | undefined,
  origin: string,
): ContentSummary {
  const kind = toContentKind(row.kind);
  return {
    id: row.id,
    kind,
    title: row.title,
    excerpt: kind === "gallery" ? row.body : excerptFromMarkdown(row.body),
    url: `${origin}${publicPath(kind, row.id)}`,
    photoUrl: emailImage(media),
  };
}

// Direct i.ytimg.com URL, not the gated proxy — an email client has no
// session for the proxy to check, and fetching a remote image is already a
// third-party fetch the reader opted into by opening the email
// (012-video-support/plan.md §2's deliberate exception). An external image
// likewise links its source URL (016-external-images §2).
function emailImage(media: MediaItem | undefined): string | undefined {
  if (media?.type === "photo") return emailPhotoUrl(media);
  if (media?.type === "video") return youtubeStillUrl(media.youtubeId);
  return undefined;
}

// "2 new posts", "1 new gallery", or "2 new posts and 1 new gallery".
export function countNewContent(items: { kind: ContentKind }[]): string {
  const galleries = items.filter((item) => item.kind === "gallery").length;
  const posts = items.length - galleries;
  const parts: string[] = [];
  if (posts > 0) parts.push(`${posts} new ${posts === 1 ? "post" : "posts"}`);
  if (galleries > 0) {
    parts.push(`${galleries} new ${galleries === 1 ? "gallery" : "galleries"}`);
  }
  return parts.join(" and ");
}

export function manageUrl(origin: string, token: string): string {
  return `${origin}/subscriptions/manage?token=${token}`;
}

// A test email (021-test-emails/plan.md §1) gets a "[Test] " prefix so the
// subscriber can tell it from the real one.
export function publishSubject(
  content: { title: string; kind: ContentKind },
  test = false,
): string {
  return `${test ? "[Test] " : ""}${content.title} — a new ${content.kind} from Tim goes to Japan`;
}

// Used by the real publish send and by the admin's test send, so a test
// can't drift from the real template, subject or management link.
export function buildNewPostEmail(
  content: ContentSummary,
  recipient: EmailRecipient,
  origin: string,
  options: { test?: boolean } = {},
): SubscriberEmail {
  const manage = manageUrl(origin, recipient.managementToken);
  return {
    to: recipient.email,
    subject: publishSubject(content, options.test),
    react: createElement(PostNotificationEmail, {
      postTitle: content.title,
      excerpt: content.excerpt,
      postUrl: content.url,
      manageUrl: manage,
      photoUrl: content.photoUrl,
      kind: content.kind,
    }),
    manageUrl: manage,
  };
}

export function buildWeeklyDigest(
  items: ContentSummary[],
  recipient: EmailRecipient,
  origin: string,
): SubscriberEmail {
  const manage = manageUrl(origin, recipient.managementToken);
  return {
    to: recipient.email,
    subject: `${countNewContent(items)} this week from Tim goes to Japan`,
    react: createElement(PostDigestEmail, { items, manageUrl: manage }),
    manageUrl: manage,
  };
}

function replyUrl(reply: ReplyForEmail, origin: string): string {
  return `${origin}${publicPath(toContentKind(reply.content.kind), reply.content.id)}`;
}

// The author's alert about one reply, or null for a reply they wrote.
export function buildReplyEmail(
  reply: ReplyForEmail,
  to: string,
  origin: string,
): OutgoingEmail | null {
  if (reply.byAuthor) return null;
  return {
    to,
    subject: `${reply.authorName} commented on "${reply.content.title}"`,
    react: createElement(CommentNotificationEmail, {
      postTitle: reply.content.title,
      commentAuthorName: reply.authorName,
      commentBody: reply.body,
      commentUrl: replyUrl(reply, origin),
    }),
  };
}

// The author's digest of replies, or null when nobody else wrote any.
export function buildReplyDigest(
  replies: ReplyForEmail[],
  to: string,
  origin: string,
): OutgoingEmail | null {
  const fromReaders = replies.filter((reply) => !reply.byAuthor);
  if (fromReaders.length === 0) return null;
  const commentWord = fromReaders.length === 1 ? "comment" : "comments";
  return {
    to,
    subject: `${fromReaders.length} new ${commentWord} on Tim goes to Japan`,
    react: createElement(CommentDigestEmail, {
      comments: fromReaders.map((reply) => ({
        postTitle: reply.content.title,
        authorName: reply.authorName,
        body: reply.body,
        url: replyUrl(reply, origin),
      })),
    }),
  };
}
