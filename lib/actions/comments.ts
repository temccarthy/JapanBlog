"use server";

import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { NeonDbError } from "@neondatabase/serverless";
import { db, rawSql } from "@/lib/db";
import { comments, commentAttempts, posts } from "@/lib/db/schema";
import { getSession } from "@/lib/session";
import { requireAuthor } from "@/lib/require-author";
import { sanitizeCommentInput } from "@/lib/sanitize-comment";
import { resolveParentId } from "@/lib/group-comments";
import {
  COMMENT_RATE_LIMIT_MAX_ATTEMPTS,
  COMMENT_RATE_LIMIT_WINDOW_MS,
} from "@/lib/comment-rate-limit";
import { getOrCreateSettings } from "@/lib/notification-settings";
import { getUnreadCommentThreads } from "@/lib/notifications";
import { getRequestOrigin } from "@/lib/request-origin";
import { sendOne } from "@/lib/email";
import CommentNotificationEmail from "@/lib/emails/CommentNotificationEmail";

export interface CommentFormState {
  error?: string;
}

// First entry of x-forwarded-for, matching 001-japan-blog-mvp/plan.md §3's
// note that NextRequest.ip no longer exists as of Next 15 — this is the
// same extraction the (unused, Firewall covered login instead) fallback
// login limiter there would have used.
async function getRequestIp(): Promise<string> {
  const forwardedFor = (await headers()).get("x-forwarded-for");
  return forwardedFor?.split(",")[0]?.trim() || "unknown";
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
    return { error: "You've been signed out. Enter the password again to reply." };
  }

  // Checked before any other work — matches 001-japan-blog-mvp/plan.md §3's
  // login-limiter ordering rationale (fail cheap and fast, before spending
  // compute on validation or DB writes a flood doesn't deserve).
  //
  // This has to run as a genuinely SERIALIZABLE transaction, not just one
  // statement. A plain `INSERT ... WHERE (SELECT count(*) ...) < N` (what
  // this used to be) still races under Postgres's default READ COMMITTED
  // isolation: two concurrent requests each evaluate the subquery against
  // the same pre-existing committed rows, both see count < N, and both
  // insert — closing the *network round-trip* gap between a separate
  // SELECT and INSERT doesn't close *this* gap, which lives inside
  // Postgres's own concurrency control. Confirmed empirically: a 13-way
  // concurrent burst against the single-statement version let 9 through
  // against a threshold of 8. SERIALIZABLE makes Postgres detect the
  // conflict and abort one of the two transactions with a `40001`
  // (serialization_failure) instead of silently letting both commit.
  // neon-http can't hold an interactive multi-statement transaction open
  // (Drizzle's own `db.transaction()` throws for this driver — see
  // lib/db/index.ts), but the raw client's `sql.transaction([...queries])`
  // runs a *fixed* batch of queries as one real transaction in a single
  // HTTP round trip, which is enough here since there's only one query.
  //
  // lib/comment-rate-limit.ts's isRateLimited() is kept as a pure,
  // unit-tested spec of the window/threshold math, but production
  // enforcement is this query, not a JS-side re-check of separately
  // fetched rows.
  const ip = await getRequestIp();
  const cutoff = new Date(Date.now() - COMMENT_RATE_LIMIT_WINDOW_MS);
  let attemptRows: { id: string }[];
  try {
    const [rows] = await rawSql.transaction(
      [
        rawSql`
          INSERT INTO comment_attempts (ip)
          SELECT ${ip}
          WHERE (
            SELECT count(*) FROM comment_attempts
            WHERE ip = ${ip} AND created_at > ${cutoff}
          ) < ${COMMENT_RATE_LIMIT_MAX_ATTEMPTS}
          RETURNING id
        `,
      ],
      { isolationLevel: "Serializable" },
    );
    attemptRows = rows as { id: string }[];
  } catch (err) {
    // A concurrent request from this IP raced this one and Postgres
    // aborted this transaction rather than let both through — treat that
    // the same as being over the threshold (fail closed, not open), don't
    // let a raw DB error surface to the reader.
    if (err instanceof NeonDbError && err.code === "40001") {
      attemptRows = [];
    } else {
      throw err;
    }
  }
  if (attemptRows.length === 0) {
    return {
      error: "You're posting comments too quickly — please wait a few minutes and try again.",
    };
  }
  // Prune old rows so the table can't grow unbounded — housekeeping, not
  // part of the atomic gate above, so it doesn't need to be in that
  // transaction.
  await db.delete(commentAttempts).where(lt(commentAttempts.createdAt, cutoff));

  const [post] = await db
    .select({ title: posts.title, publishedAt: posts.publishedAt, kind: posts.kind })
    .from(posts)
    .where(eq(posts.id, postId));
  if (!post || post.publishedAt === null) {
    return { error: "This post isn't up anymore, so you can't reply to it." };
  }
  const contentUrlPath = post.kind === "gallery" ? "galleries" : "posts";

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

  const byAuthor = session.role === "author";
  await db.insert(comments).values({
    postId,
    parentId,
    authorName: result.value.authorName,
    body: result.value.body,
    // Stamped from the session, never trusted from the form — see the
    // byAuthor column comment in lib/db/schema.ts.
    byAuthor,
    // The author already knows about their own words — stamping readAt at
    // insert keeps every "unread" query a plain `readAt IS NULL` check,
    // with no separate byAuthor filter needed (009-comment-notifications/
    // plan.md §1).
    readAt: byAuthor ? new Date() : null,
  });

  revalidatePath(`/${contentUrlPath}/${postId}`);

  // Best-effort side work, same reasoning as publishContent's notification
  // call (lib/actions/content.ts) — posting a comment must succeed
  // regardless of whether alerting the author does.
  try {
    const settings = await getOrCreateSettings();
    if (settings.commentFrequency === "instant") {
      const origin = await getRequestOrigin();
      await sendOne({
        to: process.env.AUTHOR_EMAIL ?? "",
        subject: `${result.value.authorName} commented on "${post.title}"`,
        react: CommentNotificationEmail({
          postTitle: post.title,
          commentAuthorName: result.value.authorName,
          commentBody: result.value.body,
          commentUrl: `${origin}/${contentUrlPath}/${postId}`,
        }),
      });
    }
  } catch (error) {
    console.error(`Failed to send comment notification for post ${postId}:`, error);
  }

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

  // Cheaper to revalidate both than to spend a query finding out whether
  // this comment belongs to a post or a gallery — revalidatePath is a
  // lightweight cache-tag invalidation, and the path that doesn't apply is
  // just a no-op (same reasoning as content.ts's revalidateContentPaths).
  revalidatePath(`/posts/${postId}`);
  revalidatePath(`/galleries/${postId}`);
  // A deleted comment can be the one currently sitting unread in the bell
  // (spec §8 success criteria: "Deleting a comment removes it from the
  // unread list if present") — revalidatePath above only refreshes this
  // post's own page per Next's own docs ("updates the UI immediately if
  // viewing the affected path"), not the shared layout the bell renders
  // in, so without this the bell keeps showing an entry whose comment (and
  // #comment-{id} anchor, for a hard delete) no longer exists until the
  // author's next navigation.
  revalidateEverywhere();
}

// Purges every cached path rather than just the post the caller happened to
// run on — necessary because, unlike createComment above, every action
// below (and deleteComment above) needs to refresh the notification bell,
// which renders on every authenticated route via
// app/(authenticated)/layout.tsx, not just one post page. Confirmed against
// Next's own docs (node_modules/next/dist/docs/.../revalidatePath.md) as
// the documented way to do this (009-comment-notifications/plan.md §3).
function revalidateEverywhere() {
  revalidatePath("/", "layout");
}

export async function markCommentsRead(ids: string[]) {
  await requireAuthor();
  if (ids.length === 0) return;

  await db
    .update(comments)
    .set({ readAt: new Date() })
    .where(and(inArray(comments.id, ids), isNull(comments.readAt)));

  revalidateEverywhere();
}

export async function markCommentUnread(commentId: string) {
  await requireAuthor();

  await db
    .update(comments)
    .set({ readAt: null })
    .where(
      and(
        eq(comments.id, commentId),
        eq(comments.byAuthor, false),
        isNull(comments.deletedAt),
      ),
    );

  revalidateEverywhere();
}

export async function markAllCommentsRead() {
  await requireAuthor();

  await db
    .update(comments)
    .set({ readAt: new Date() })
    .where(isNull(comments.readAt));

  revalidateEverywhere();
}

// Client-callable wrapper around getUnreadCommentThreads, so
// NotificationBell can refetch on its own. Needed because Next's shared
// layouts (where the bell renders — app/(authenticated)/layout.tsx) don't
// refetch on ordinary client-side navigation, only the page segment does
// (confirmed against node_modules/next/dist/docs/.../staleTimes.md: "shared
// layouts won't automatically be refetched on every navigation") — so a
// comment created in a different browser session never reaches this bell
// through revalidatePath/router.refresh() alone, since nothing in THIS
// session ever calls either. Polling this on an interval was considered
// and explicitly deferred; this only covers "the author navigates while
// the bell is stale," not "the author sits idle on one page."
export async function fetchUnreadCommentThreads() {
  await requireAuthor();
  return getUnreadCommentThreads();
}
