import { normalizeEmail } from "@/lib/normalize-email";

// The one check of what someone types into a subscription form. No
// database, so it can be unit tested.

export type SubscriptionFrequency = "immediate" | "weekly";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isSubscriptionFrequency(
  value: FormDataEntryValue | null,
): value is SubscriptionFrequency {
  return value === "immediate" || value === "weekly";
}

// `missingFrequency` is the message for no valid frequency: readers and the
// author are asked in different words.
export function parseSubscriptionInput(
  rawEmail: FormDataEntryValue | null,
  rawFrequency: FormDataEntryValue | null,
  missingFrequency: string,
):
  | { ok: true; email: string; frequency: SubscriptionFrequency }
  | { ok: false; error: string } {
  if (typeof rawEmail !== "string" || rawEmail.trim().length === 0) {
    return { ok: false, error: "Email is required." };
  }
  const email = normalizeEmail(rawEmail);
  if (!EMAIL_PATTERN.test(email)) {
    return { ok: false, error: "Enter a valid email address." };
  }
  if (!isSubscriptionFrequency(rawFrequency)) {
    return { ok: false, error: missingFrequency };
  }
  return { ok: true, email, frequency: rawFrequency };
}
