import { randomBytes } from "node:crypto";

// 256 bits, base64url-encoded (~43 chars, URL-safe) — the sole credential
// for a subscriber's /subscriptions/manage page (003-subscriptions/plan.md
// §2), so it has to be unguessable, not just unique.
export function generateSubscriptionToken(): string {
  return randomBytes(32).toString("base64url");
}
