// Maps Resend's `last_event` to the short words and colour the admin
// Subscriptions row shows after a test email (021-test-emails/plan.md §4).
export type EmailStatusTone = "success" | "danger" | "neutral";

const STATUS: Record<string, { label: string; tone: EmailStatusTone }> = {
  queued: { label: "Sending", tone: "neutral" },
  scheduled: { label: "Sending", tone: "neutral" },
  sent: { label: "Sent", tone: "neutral" },
  delivered: { label: "Delivered", tone: "success" },
  opened: { label: "Delivered", tone: "success" },
  clicked: { label: "Delivered", tone: "success" },
  delivery_delayed: { label: "Delayed", tone: "neutral" },
  bounced: { label: "Bounced", tone: "danger" },
  complained: { label: "Marked as spam", tone: "danger" },
  suppressed: { label: "Suppressed", tone: "danger" },
  failed: { label: "Failed", tone: "danger" },
  canceled: { label: "Failed", tone: "danger" },
};

export function describeEmailStatus(lastEvent: string): {
  label: string;
  tone: EmailStatusTone;
} {
  // An event Resend adds later still shows as something, in neutral.
  return STATUS[lastEvent] ?? { label: lastEvent.replace(/_/g, " "), tone: "neutral" };
}
