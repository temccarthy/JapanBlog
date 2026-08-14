// Trims + lowercases so subscriptions.email's unique constraint doesn't
// need a functional index — every write goes through this first
// (003-subscriptions/plan.md §2).
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
