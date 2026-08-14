"use server";

import { eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { subscriptions } from "@/lib/db/schema";
import { getSession } from "@/lib/session";
import { getRequestOrigin } from "@/lib/request-origin";
import { normalizeEmail } from "@/lib/normalize-email";
import { generateSubscriptionToken } from "@/lib/subscription-token";
import { sendOne } from "@/lib/email";
import ConfirmSubscriptionEmail from "@/lib/emails/ConfirmSubscriptionEmail";
import ManagementLinkEmail from "@/lib/emails/ManagementLinkEmail";
import { describeMutationError } from "@/lib/mutation-error";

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
    return { error: "You must be signed in to subscribe." };
  }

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
    return { error: "Choose how often you'd like to hear from us." };
  }

  const [existing] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.email, email));

  if (existing) {
    await db
      .update(subscriptions)
      .set({ frequency })
      .where(eq(subscriptions.id, existing.id));

    // Already confirmed — this is a returning subscriber changing their
    // mind, not a new signup. Re-confirming would be friction with no
    // security purpose, since they already proved control of the address
    // once (plan §4).
    if (existing.confirmedAt === null) {
      try {
        await sendConfirmationEmail(email, existing.managementToken);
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

  const token = generateSubscriptionToken();
  await db.insert(subscriptions).values({ email, frequency, managementToken: token });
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
    return { error: "This link is no longer valid." };
  }

  const frequency = formData.get("frequency");
  if (!isSubscriptionFrequency(frequency)) {
    return { error: "Choose how often you'd like to hear from us." };
  }

  const result = await db
    .update(subscriptions)
    .set({ frequency })
    .where(eq(subscriptions.managementToken, token))
    .returning({ id: subscriptions.id });
  if (result.length === 0) {
    return { error: "This link is no longer valid." };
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
