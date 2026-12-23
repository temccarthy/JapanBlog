"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSession } from "@/lib/session";
import { requireAuthor } from "@/lib/require-author";
import { allowAttempt } from "@/lib/attempt-limit";
import { getEmailStatus } from "@/lib/email";
import { sendTestEmail } from "@/lib/send-content-emails";
import { describeMutationError } from "@/lib/mutation-error";
import {
  isSubscriptionFrequency,
  parseSubscriptionInput,
} from "@/lib/subscription-input";
import * as subscribers from "@/lib/subscribers";

// The subscription forms' entry points: who may call, what the form said,
// and which pages to refresh. The rules are in lib/subscribers.ts.

const TOO_QUICKLY =
  "You're submitting this too quickly — please wait a few minutes and try again.";
const READER_FREQUENCY = "Choose how often you'd like an email.";
const AUTHOR_FREQUENCY = "Choose a frequency.";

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

  if (!(await allowAttempt("subscribe"))) return { error: TOO_QUICKLY };

  const input = parseSubscriptionInput(
    formData.get("email"),
    formData.get("frequency"),
    READER_FREQUENCY,
  );
  if (!input.ok) return { error: input.error };

  const result = await subscribers.subscribe(input.email, input.frequency);
  return result.ok ? { success: true } : { error: result.error };
}

// Public — reached from an emailed confirm link, no session (plan §3).
// Returns whether a matching subscription was found, for the page to show
// the right message.
export async function confirmSubscription(token: string): Promise<boolean> {
  return subscribers.confirmByToken(token);
}

export interface ManageSubscriptionState {
  error?: string;
  success?: boolean;
}

// Public — the token is the credential.
export async function updateSubscriptionByToken(
  _prevState: ManageSubscriptionState,
  formData: FormData,
): Promise<ManageSubscriptionState> {
  const token = formData.get("token");
  const frequency = formData.get("frequency");
  if (!isSubscriptionFrequency(frequency)) return { error: READER_FREQUENCY };

  const result = await subscribers.setFrequencyByToken(
    typeof token === "string" ? token : "",
    frequency,
  );
  return result.ok ? { success: true } : { error: result.error };
}

// Public. Redirects back to the manage page with a flag so it can render a
// "you've been unsubscribed" state instead of a broken lookup on the
// now-gone token.
export async function unsubscribeByToken(token: string): Promise<void> {
  await subscribers.removeByToken(token);
  redirect(`/subscriptions/manage?unsubscribed=1`);
}

export interface ResendLinkState {
  submitted?: boolean;
  error?: string;
}

// Public, email input only. The try is counted before the address is looked
// at, and the answer is the same whether or not it's subscribed, so neither
// gives away who is (see subscribers.sendFreshLink).
export async function resendManagementLink(
  _prevState: ResendLinkState,
  formData: FormData,
): Promise<ResendLinkState> {
  if (!(await allowAttempt("subscribe"))) return { error: TOO_QUICKLY };

  const email = formData.get("email");
  if (typeof email === "string" && email.trim().length > 0) {
    await subscribers.sendFreshLink(email);
  }
  return { submitted: true };
}

// --- Admin actions (author-only) ---

export async function adminListSubscriptions() {
  await requireAuthor();
  return subscribers.listSubscribers();
}

export interface AdminSubscriptionState {
  error?: string;
}

export async function adminAddSubscription(
  _prevState: AdminSubscriptionState,
  formData: FormData,
): Promise<AdminSubscriptionState> {
  await requireAuthor();

  const input = parseSubscriptionInput(
    formData.get("email"),
    formData.get("frequency"),
    AUTHOR_FREQUENCY,
  );
  if (!input.ok) return { error: input.error };

  const result = await subscribers.addConfirmed(input.email, input.frequency);
  if (!result.ok) return { error: result.error };

  revalidatePath("/admin/subscriptions");
  return {};
}

export async function adminUpdateSubscription(
  id: string,
  _prevState: AdminSubscriptionState,
  formData: FormData,
): Promise<AdminSubscriptionState> {
  await requireAuthor();

  const input = parseSubscriptionInput(
    formData.get("email"),
    formData.get("frequency"),
    AUTHOR_FREQUENCY,
  );
  if (!input.ok) return { error: input.error };

  const result = await subscribers.updateSubscriber(id, input.email, input.frequency);
  if (!result.ok) return { error: result.error };

  revalidatePath("/admin/subscriptions");
  return {};
}

export async function adminDeleteSubscription(id: string): Promise<void> {
  await requireAuthor();
  await subscribers.removeById(id);
  revalidatePath("/admin/subscriptions");
}

export type TestEmailResult = { emailId: string } | { error: string };

// Re-sends the real new-post email for the latest published item to one
// subscriber, confirmed or not (021-test-emails/plan.md §3). Writes nothing:
// no notifiedAt claim, no revalidation.
export async function adminSendTestEmail(
  subscriptionId: string,
): Promise<TestEmailResult> {
  await requireAuthor();

  try {
    const subscriber = await subscribers.getSubscriberById(subscriptionId);
    if (!subscriber) return { error: "That subscriber no longer exists." };
    return await sendTestEmail(subscriber);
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
