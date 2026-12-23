// How many tries one internet connection gets, and over how long. No
// database import, so the e2e specs can read the numbers; enforcement is
// lib/attempt-limit.ts.
export type AttemptKind = "reply" | "subscribe";

export const ATTEMPT_POLICIES: Record<AttemptKind, { max: number; windowMs: number }> = {
  // Generous on purpose (constitution: don't lock out legitimate readers
  // behind carrier-grade NAT) — meant to stop a script hammering the form,
  // not to limit a normal back-and-forth conversation.
  reply: { max: 8, windowMs: 5 * 60 * 1000 },
  // Tighter: subscribing or asking for a link is a rare, deliberate action
  // (003-subscriptions/plan.md §8). The two share this count.
  subscribe: { max: 3, windowMs: 5 * 60 * 1000 },
};
