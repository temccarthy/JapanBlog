"use server";

import { desc, eq, lt, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { NeonDbError } from "@neondatabase/serverless";
import { db, rawSql } from "@/lib/db";
import { subscriptions, subscriptionAttempts } from "@/lib/db/schema";
import { getSession } from "@/lib/session";
import { requireAuthor } from "@/lib/require-author";
import { getRequestOrigin } from "@/lib/request-origin";
import { normalizeEmail } from "@/lib/normalize-email";
import { generateSubscriptionToken } from "@/lib/subscription-token";
import { sendOne, sendBatch, getEmailStatus } from "@/lib/email";
import {
  buildPublishEmail,
  getLatestPublishedContent,
  getPublishPhotoUrl,
} from "@/lib/notifications";
import ConfirmSubscriptionEmail from "@/lib/emails/ConfirmSubscriptionEmail";
import ManagementLinkEmail from "@/lib/emails/ManagementLinkEmail";
import { describeMutationError } from "@/lib/mutation-error";
import {
  SUBSCRIPTION_RATE_LIMIT_MAX_ATTEMPTS,
  SUBSCRIPTION_RATE_LIMIT_WINDOW_MS,
} from "@/lib/subscription-rate-limit";

// First entry of x-forwarded-for, matching lib/actions/comments.ts's same
// extraction (NextRequest.ip no longer exists as of Next 15).
async function getRequestIp(): Promise<string> {
  const forwardedFor = (await headers()).get("x-forwarded-for");
  return forwardedFor?.split(",")[0]?.trim() || "unknown";
}

export type SubscriptionFrequency = "immediate" | "weekly";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isSubscriptionFrequency(
  value: FormDataEntryValue | null,
): value is SubscriptionFrequency {
  return value === "immediate" || value === "weekly";
}

async function sendConfirmationEmail(
  email: string,
  token: string,
): Promise<void> {
  const origin = await getRequestOrigin();
  await sendOne({
    to: email,
    subject: "Confirm your subscription to Tim goes to Japan",
    react: ConfirmSubscriptionEmail({
      confirmUrl: `${origin}/subscriptions/confirm?token=${token}`,
    }),
  });
}

async function sendManagementLinkEmail(
  email: string,
  token: string,
): Promise<void> {
  const origin = await getRequestOrigin();
  await sendOne({
    to: email,
    subject: "Your subscription link for Tim goes to Japan",
    react: ManagementLinkEmail({
      manageUrl: `${origin}/subscriptions/manage?token=${token}`,
    }),
  });
}

export interface SubscribeState {
  error?: string;
  success?: boolean;
}

// Any authenticated session (reader or author) can subscribe — this runs
// from a form on the already-gated /subscriptions page, not a new public
// surface (003-subscriptions/plan.md §3).
export async function subscribe(
  _prevState: SubscribeState,
  formData: FormData,
): Promise<SubscribeState> {
  const session = await getSession();
  if (!session.role) {
    return { error: "You've been signed out. Enter the password again to subscribe." };
  }

  // Honeypot: a real visitor never sees or fills this field (hidden via
  // CSS, not type="hidden" — some bots skip those specifically). A
  // filled value short-circuits to the same success state a real
  // subscriber sees, without inserting anything or sending mail, so a
  // bot gets no signal that it was caught (plan §8).
  const honeypot = formData.get("website");
  if (typeof honeypot === "string" && honeypot.length > 0) {
    return { success: true };
  }

  // Checked before any other work — same fail-cheap-and-fast ordering as
  // createComment's rate limiter, and the same reason this has to be one
  // genuinely SERIALIZABLE transaction rather than a separate SELECT then
  // INSERT: two concurrent requests would otherwise both see a
  // pre-threshold count and both insert (002-replies/plan.md §5a).
  const ip = await getRequestIp();
  const cutoff = new Date(Date.now() - SUBSCRIPTION_RATE_LIMIT_WINDOW_MS);
  let attemptRows: { id: string }[];
  try {
    const [rows] = await rawSql.transaction(
      [
        rawSql`
          INSERT INTO subscription_attempts (ip)
          SELECT ${ip}
          WHERE (
            SELECT count(*) FROM subscription_attempts
            WHERE ip = ${ip} AND created_at > ${cutoff}
          ) < ${SUBSCRIPTION_RATE_LIMIT_MAX_ATTEMPTS}
          RETURNING id
        `,
      ],
      { isolationLevel: "Serializable" },
    );
    attemptRows = rows as { id: string }[];
  } catch (err) {
    if (err instanceof NeonDbError && err.code === "40001") {
      attemptRows = [];
    } else {
      throw err;
    }
  }
  if (attemptRows.length === 0) {
    return {
      error: "You're submitting this too quickly — please wait a few minutes and try again.",
    };
  }
  await db
    .delete(subscriptionAttempts)
    .where(lt(subscriptionAttempts.createdAt, cutoff));

  const rawEmail = formData.get("email");
  if (typeof rawEmail !== "string" || rawEmail.trim().length === 0) {
    return { error: "Email is required." };
  }
  const email = normalizeEmail(rawEmail);
  if (!EMAIL_PATTERN.test(email)) {
    return { error: "Enter a valid email address." };
  }

  const frequency = formData.get("frequency");
  if (!isSubscriptionFrequency(frequency)) {
    return { error: "Choose how often you'd like an email." };
  }

  const [existing] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.email, email));

  if (existing) {
    return updateExistingSubscription(
      email,
      frequency,
      existing.id,
      existing.managementToken,
      existing.confirmedAt,
    );
  }

  const token = generateSubscriptionToken();
  try {
    await db.insert(subscriptions).values({ email, frequency, managementToken: token });
  } catch (error) {
    // Lost a race with a concurrent request inserting the same email
    // between the SELECT above and this INSERT — fall back to the same
    // update path the pre-existing-row case above takes, rather than
    // surfacing the raw unique-constraint violation.
    if (error instanceof NeonDbError && error.code === "23505") {
      const [raced] = await db
        .select()
        .from(subscriptions)
        .where(eq(subscriptions.email, email));
      if (raced) {
        return updateExistingSubscription(
          email,
          frequency,
          raced.id,
          raced.managementToken,
          raced.confirmedAt,
        );
      }
    }
    return {
      error: describeMutationError(error, "Couldn't subscribe — try again in a moment."),
    };
  }
  try {
    await sendConfirmationEmail(email, token);
  } catch (error) {
    // The row stays — a subsequent "resend my link" can still recover it
    // once sending is working again, same as any other unconfirmed signup.
    return {
      error: describeMutationError(
        error,
        "Couldn't send the confirmation email — try again in a moment.",
      ),
    };
  }
  return { success: true };
}

// Shared by both the pre-existing-row path in subscribe() and its
// lost-the-insert-race fallback, above.
async function updateExistingSubscription(
  email: string,
  frequency: SubscriptionFrequency,
  id: string,
  managementToken: string,
  confirmedAt: Date | null,
): Promise<SubscribeState> {
  await db
    .update(subscriptions)
    .set({ frequency })
    .where(eq(subscriptions.id, id));

  // Already confirmed — this is a returning subscriber changing their
  // mind, not a new signup. Re-confirming would be friction with no
  // security purpose, since they already proved control of the address
  // once (plan §4).
  if (confirmedAt === null) {
    try {
      await sendConfirmationEmail(email, managementToken);
    } catch (error) {
      return {
        error: describeMutationError(
          error,
          "Couldn't send the confirmation email — try again in a moment.",
        ),
      };
    }
  }
  return { success: true };
}

// Public — reached from an emailed confirm link, no session (plan §3).
// Idempotent (COALESCE) so a second click, or a mail client that
// prefetches links, can't cause any harm. Returns whether a matching
// subscription was found, for the page to show the right message.
export async function confirmSubscription(token: string): Promise<boolean> {
  const result = await db
    .update(subscriptions)
    .set({ confirmedAt: sql`coalesce(${subscriptions.confirmedAt}, now())` })
    .where(eq(subscriptions.managementToken, token))
    .returning({ id: subscriptions.id });
  return result.length > 0;
}

export interface ManageSubscriptionState {
  error?: string;
  success?: boolean;
}

// Public — the token alone is sufficient authorization, confirmed or not
// (plan §4).
export async function updateSubscriptionByToken(
  _prevState: ManageSubscriptionState,
  formData: FormData,
): Promise<ManageSubscriptionState> {
  const token = formData.get("token");
  if (typeof token !== "string" || token.length === 0) {
    return { error: "This link has expired or you've unsubscribed. You can subscribe again from the Subscribe page." };
  }

  const frequency = formData.get("frequency");
  if (!isSubscriptionFrequency(frequency)) {
    return { error: "Choose how often you'd like an email." };
  }

  const result = await db
    .update(subscriptions)
    .set({ frequency })
    .where(eq(subscriptions.managementToken, token))
    .returning({ id: subscriptions.id });
  if (result.length === 0) {
    return { error: "This link has expired or you've unsubscribed. You can subscribe again from the Subscribe page." };
  }
  return { success: true };
}

// Public. Hard-deletes the row (plan §2) — redirects back to the manage
// page with a flag so it can render a "you've been unsubscribed" state
// instead of a broken lookup on the now-gone token.
export async function unsubscribeByToken(token: string): Promise<void> {
  await db.delete(subscriptions).where(eq(subscriptions.managementToken, token));
  redirect(`/subscriptions/manage?unsubscribed=1`);
}

export interface ResendLinkState {
  submitted?: boolean;
}

// Public, email input only. Always returns the same result whether or not
// a matching subscription exists — a different response for "found" vs
// "not found" would let anyone probe which addresses are subscribed,
// which constitution principle 3 (reader privacy) rules out (plan §4).
export async function resendManagementLink(
  _prevState: ResendLinkState,
  formData: FormData,
): Promise<ResendLinkState> {
  const rawEmail = formData.get("email");
  if (typeof rawEmail === "string" && rawEmail.trim().length > 0) {
    const email = normalizeEmail(rawEmail);
    const [existing] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.email, email));

    try {
      if (existing && existing.confirmedAt === null) {
        await sendConfirmationEmail(email, existing.managementToken);
      } else if (existing) {
        await sendManagementLinkEmail(email, existing.managementToken);
      }
    } catch (error) {
      // unstable_rethrow still lets a real Next.js redirect/notFound
      // control-flow "error" through — everything else is swallowed so
      // the response stays generic (hit or miss, sent or failed) either
      // way, per this function's whole reason for existing.
      describeMutationError(error, "");
    }
  }

  return { submitted: true };
}

// --- Admin actions (author-only) ---

export async function adminListSubscriptions() {
  await requireAuthor();
  return db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt));
}

export interface AdminSubscriptionState {
  error?: string;
}

// Confirmed immediately, no confirmation email — the author is vouching
// for this address directly (e.g. someone asked in person), so double
// opt-in doesn't apply the same way it does to a self-service signup
// (plan §4).
export async function adminAddSubscription(
  _prevState: AdminSubscriptionState,
  formData: FormData,
): Promise<AdminSubscriptionState> {
  await requireAuthor();

  const rawEmail = formData.get("email");
  if (typeof rawEmail !== "string" || rawEmail.trim().length === 0) {
    return { error: "Email is required." };
  }
  const email = normalizeEmail(rawEmail);
  if (!EMAIL_PATTERN.test(email)) {
    return { error: "Enter a valid email address." };
  }
  const frequency = formData.get("frequency");
  if (!isSubscriptionFrequency(frequency)) {
    return { error: "Choose a frequency." };
  }

  const [existing] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.email, email));
  if (existing) {
    return { error: "That email is already subscribed." };
  }

  try {
    await db.insert(subscriptions).values({
      email,
      frequency,
      managementToken: generateSubscriptionToken(),
      confirmedAt: new Date(),
    });
  } catch (error) {
    return {
      error: describeMutationError(
        error,
        "Couldn't save — that email may already be subscribed.",
      ),
    };
  }

  revalidatePath("/admin/subscriptions");
  return {};
}

export async function adminUpdateSubscription(
  id: string,
  _prevState: AdminSubscriptionState,
  formData: FormData,
): Promise<AdminSubscriptionState> {
  await requireAuthor();

  const rawEmail = formData.get("email");
  if (typeof rawEmail !== "string" || rawEmail.trim().length === 0) {
    return { error: "Email is required." };
  }
  const email = normalizeEmail(rawEmail);
  if (!EMAIL_PATTERN.test(email)) {
    return { error: "Enter a valid email address." };
  }
  const frequency = formData.get("frequency");
  if (!isSubscriptionFrequency(frequency)) {
    return { error: "Choose a frequency." };
  }

  try {
    await db
      .update(subscriptions)
      .set({ email, frequency })
      .where(eq(subscriptions.id, id));
  } catch (error) {
    return {
      error: describeMutationError(
        error,
        "Couldn't save — that email may already be in use.",
      ),
    };
  }

  revalidatePath("/admin/subscriptions");
  return {};
}

export async function adminDeleteSubscription(id: string): Promise<void> {
  await requireAuthor();
  await db.delete(subscriptions).where(eq(subscriptions.id, id));
  revalidatePath("/admin/subscriptions");
}

export type TestEmailResult = { emailId: string } | { error: string };

// Re-sends the real new-post email for the latest published item to one
// subscriber, confirmed or not (021-test-emails/plan.md §3). Writes nothing:
// no notifiedAt claim, no revalidation. Goes through sendBatch (not sendOne)
// so it carries the same List-Unsubscribe headers as the real thing.
export async function adminSendTestEmail(
  subscriptionId: string,
): Promise<TestEmailResult> {
  await requireAuthor();

  const [subscription] = await db
    .select({
      email: subscriptions.email,
      managementToken: subscriptions.managementToken,
    })
    .from(subscriptions)
    .where(eq(subscriptions.id, subscriptionId));
  if (!subscription) return { error: "That subscriber no longer exists." };

  const content = await getLatestPublishedContent();
  if (!content) return { error: "Publish something first." };

  try {
    const [photoUrl, origin] = await Promise.all([
      getPublishPhotoUrl(content.id),
      getRequestOrigin(),
    ]);
    const [emailId] = await sendBatch([
      buildPublishEmail(content, photoUrl, subscription, origin, { test: true }),
    ]);
    if (!emailId) return { error: "The email provider didn't confirm the send." };
    return { emailId };
  } catch (error) {
    return {
      error: describeMutationError(error, "Couldn't send the test email."),
    };
  }
}

export type TestEmailStatusResult = { status: string } | { error: string };

const RESEND_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Returns only the status, never the email's content or recipients, so an
// ID sent from the client can't be used to read mail (plan §3).
export async function adminGetTestEmailStatus(
  emailId: string,
): Promise<TestEmailStatusResult> {
  await requireAuthor();
  if (!RESEND_ID_PATTERN.test(emailId)) return { error: "Not a valid email ID." };
  try {
    return { status: await getEmailStatus(emailId) };
  } catch (error) {
    return {
      error: describeMutationError(error, "Couldn't check the email's status."),
    };
  }
}
