import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { asNeonDbError } from "@/lib/db-error";
import { subscriptions } from "@/lib/db/schema";
import { manageUrl } from "@/lib/content-emails";
import { sendOne } from "@/lib/email";
import ConfirmSubscriptionEmail from "@/lib/emails/ConfirmSubscriptionEmail";
import ManagementLinkEmail from "@/lib/emails/ManagementLinkEmail";
import { normalizeEmail } from "@/lib/normalize-email";
import { getRequestOrigin } from "@/lib/request-origin";
import type { SubscriptionFrequency } from "@/lib/subscription-input";
import { generateSubscriptionToken } from "@/lib/subscription-token";

// Every rule about who is subscribed (024-architecture-deepening-2/plan.md
// Part B). Addresses arrive already checked and tidied by
// lib/subscription-input.ts. Failures come back as fixed messages that are
// safe to show anyone; the real error is only logged.
//
// Deliberately a plain module, not "use server": none of these functions
// checks who's calling. The Server Actions in lib/actions/subscriptions.ts
// do, so never re-export anything from here through a "use server" file.

export type SubscriberResult = { ok: true } | { ok: false; error: string };

const ALREADY_SUBSCRIBED = "That email is already subscribed.";
const LINK_EXPIRED =
  "This link has expired or you've unsubscribed. You can subscribe again from the Subscribe page.";

async function sendConfirmationEmail(email: string, token: string): Promise<void> {
  const origin = await getRequestOrigin();
  await sendOne({
    to: email,
    subject: "Confirm your subscription to Tim goes to Japan",
    react: ConfirmSubscriptionEmail({
      confirmUrl: `${origin}/subscriptions/confirm?token=${token}`,
    }),
  });
}

async function sendManagementLinkEmail(email: string, token: string): Promise<void> {
  const origin = await getRequestOrigin();
  await sendOne({
    to: email,
    subject: "Your subscription link for Tim goes to Japan",
    react: ManagementLinkEmail({ manageUrl: manageUrl(origin, token) }),
  });
}

// A new address, or a returning one changing its frequency. One statement,
// so two sign-ups with the same address at the same moment become one new
// subscription and one change to it.
export async function subscribe(
  email: string,
  frequency: SubscriptionFrequency,
): Promise<SubscriberResult> {
  let row: { managementToken: string; confirmedAt: Date | null };
  try {
    [row] = await db
      .insert(subscriptions)
      .values({ email, frequency, managementToken: generateSubscriptionToken() })
      .onConflictDoUpdate({ target: subscriptions.email, set: { frequency } })
      .returning({
        managementToken: subscriptions.managementToken,
        confirmedAt: subscriptions.confirmedAt,
      });
  } catch (error) {
    console.error("Failed to subscribe:", error);
    return { ok: false, error: "Couldn't subscribe — try again in a moment." };
  }

  // Already confirmed — a returning subscriber changing their mind, not a
  // new signup. They proved control of the address once, so confirming
  // again would be friction with no security purpose
  // (003-subscriptions/plan.md §4).
  if (row.confirmedAt !== null) return { ok: true };

  try {
    await sendConfirmationEmail(email, row.managementToken);
  } catch (error) {
    // The row stays — asking for a fresh link can still recover it once
    // sending works again, same as any other unconfirmed signup.
    console.error("Failed to send a confirmation email:", error);
    return {
      ok: false,
      error: "Couldn't send the confirmation email — try again in a moment.",
    };
  }
  return { ok: true };
}

// Confirmed immediately, no confirmation email — the author is vouching for
// this address directly, so double opt-in doesn't apply the way it does to
// a self-service signup (003-subscriptions/plan.md §4).
export async function addConfirmed(
  email: string,
  frequency: SubscriptionFrequency,
): Promise<SubscriberResult> {
  try {
    const added = await db
      .insert(subscriptions)
      .values({
        email,
        frequency,
        managementToken: generateSubscriptionToken(),
        confirmedAt: new Date(),
      })
      .onConflictDoNothing({ target: subscriptions.email })
      .returning({ id: subscriptions.id });
    return added.length > 0 ? { ok: true } : { ok: false, error: ALREADY_SUBSCRIBED };
  } catch (error) {
    console.error("Failed to add a subscriber:", error);
    return { ok: false, error: "Couldn't save — try again in a moment." };
  }
}

export async function updateSubscriber(
  id: string,
  email: string,
  frequency: SubscriptionFrequency,
): Promise<SubscriberResult> {
  try {
    await db
      .update(subscriptions)
      .set({ email, frequency })
      .where(eq(subscriptions.id, id));
    return { ok: true };
  } catch (error) {
    if (asNeonDbError(error)?.code === "23505") {
      return { ok: false, error: ALREADY_SUBSCRIBED };
    }
    console.error("Failed to update a subscriber:", error);
    return { ok: false, error: "Couldn't save — try again in a moment." };
  }
}

// The token alone is sufficient authorization, confirmed or not
// (003-subscriptions/plan.md §4).
export async function setFrequencyByToken(
  token: string,
  frequency: SubscriptionFrequency,
): Promise<SubscriberResult> {
  if (token.length === 0) return { ok: false, error: LINK_EXPIRED };
  try {
    const updated = await db
      .update(subscriptions)
      .set({ frequency })
      .where(eq(subscriptions.managementToken, token))
      .returning({ id: subscriptions.id });
    return updated.length > 0 ? { ok: true } : { ok: false, error: LINK_EXPIRED };
  } catch (error) {
    console.error("Failed to change a subscription:", error);
    return { ok: false, error: "Couldn't save — try again in a moment." };
  }
}

// Whether a subscription matched. Idempotent (COALESCE), so a second click,
// or a mail client that prefetches links, can't cause any harm.
export async function confirmByToken(token: string): Promise<boolean> {
  const confirmed = await db
    .update(subscriptions)
    .set({ confirmedAt: sql`coalesce(${subscriptions.confirmedAt}, now())` })
    .where(eq(subscriptions.managementToken, token))
    .returning({ id: subscriptions.id });
  return confirmed.length > 0;
}

// Removing hard-deletes the row (003-subscriptions/plan.md §2).
export async function removeByToken(token: string): Promise<void> {
  await db.delete(subscriptions).where(eq(subscriptions.managementToken, token));
}

export async function removeByEmail(email: string): Promise<void> {
  await db.delete(subscriptions).where(eq(subscriptions.email, normalizeEmail(email)));
}

export async function removeById(id: string): Promise<void> {
  await db.delete(subscriptions).where(eq(subscriptions.id, id));
}

export async function listSubscribers() {
  return db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt));
}

export async function getSubscriberByToken(token: string) {
  const [subscriber] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.managementToken, token));
  return subscriber ?? null;
}

export async function getSubscriberById(id: string) {
  const [subscriber] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, id));
  return subscriber ?? null;
}

// Sends whichever link fits: confirm for an unconfirmed address, manage for
// a confirmed one, nothing for one that isn't subscribed. Says nothing about
// which, not even on failure: a different answer for "found" would let
// anyone probe which addresses are subscribed (constitution principle 3).
export async function sendFreshLink(rawEmail: string): Promise<void> {
  const email = normalizeEmail(rawEmail);
  try {
    const [subscriber] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.email, email));
    if (!subscriber) return;
    if (subscriber.confirmedAt === null) {
      await sendConfirmationEmail(email, subscriber.managementToken);
    } else {
      await sendManagementLinkEmail(email, subscriber.managementToken);
    }
  } catch (error) {
    console.error("Failed to send a fresh subscription link:", error);
  }
}
