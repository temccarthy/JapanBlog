import { Resend } from "resend";
import type { ReactElement } from "react";

if (!process.env.RESEND_API_KEY) {
  throw new Error("RESEND_API_KEY is not set — see .env.example.");
}
if (!process.env.RESEND_FROM_EMAIL) {
  throw new Error("RESEND_FROM_EMAIL is not set — see .env.example.");
}

const resend = new Resend(process.env.RESEND_API_KEY);
const from = `Tim goes to Japan blog <${process.env.RESEND_FROM_EMAIL}>`;

export interface OutgoingEmail {
  to: string;
  subject: string;
  react: ReactElement;
}

/**
 * A single-recipient send — used for the author's own comment
 * notifications (003-subscriptions/plan.md §7). No List-Unsubscribe
 * header: that's for subscriber-facing list mail, and the author already
 * manages their own settings from the admin panel.
 */
export async function sendOne(email: OutgoingEmail): Promise<void> {
  const { error } = await resend.emails.send({
    from,
    to: email.to,
    subject: email.subject,
    react: email.react,
  });
  if (error) {
    throw new Error(`Failed to send email to ${email.to}: ${error.message}`);
  }
}

/**
 * Reader-facing sends — one Resend `/emails/batch` call, up to 100 emails
 * (comfortably above the expected 10-50 subscriber volume, plan §1). Each
 * message carries its own List-Unsubscribe headers pointing at that
 * subscriber's own management link, per plan §7 — never a shared value
 * across the batch.
 */
export async function sendBatch(
  emails: (OutgoingEmail & { manageUrl: string })[],
): Promise<void> {
  if (emails.length === 0) return;

  const { error } = await resend.batch.send(
    emails.map((email) => ({
      from,
      to: email.to,
      subject: email.subject,
      react: email.react,
      headers: {
        "List-Unsubscribe": `<${email.manageUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    })),
  );
  if (error) {
    throw new Error(`Failed to send batch email: ${error.message}`);
  }
}
