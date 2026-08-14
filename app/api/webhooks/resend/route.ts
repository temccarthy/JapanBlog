import { NextRequest, NextResponse } from "next/server";
import { Webhook, WebhookVerificationError } from "svix";
import { eq } from "drizzle-orm";
import type { WebhookEventPayload } from "resend";
import { db } from "@/lib/db";
import { subscriptions } from "@/lib/db/schema";
import { normalizeEmail } from "@/lib/normalize-email";

// Hit by Resend's own infrastructure, never a browser — no session,
// authenticated instead by verifying Resend's Svix-signed request
// (003-subscriptions/plan.md §8). Exempted from proxy.ts's session gate
// the same way api/cron/digests is.
export async function POST(request: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    console.error("RESEND_WEBHOOK_SECRET is not set — see .env.example.");
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }

  // The raw body string, not a parsed/re-serialized one — the signature
  // is computed over these exact bytes, and re-serializing JSON can
  // silently change whitespace/key order enough to break verification.
  const payload = await request.text();
  const svixId = request.headers.get("svix-id");
  const svixTimestamp = request.headers.get("svix-timestamp");
  const svixSignature = request.headers.get("svix-signature");
  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json({ error: "Missing signature headers" }, { status: 400 });
  }

  let event: WebhookEventPayload;
  try {
    event = new Webhook(secret).verify(payload, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    }) as WebhookEventPayload;
  } catch (error) {
    if (error instanceof WebhookVerificationError) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
    throw error;
  }

  // "Permanent" = hard bounce (never deliverable) — "Transient"/
  // "Undetermined" get left alone, since those can still succeed later.
  if (event.type === "email.bounced" && event.data.bounce.type === "Permanent") {
    for (const recipient of event.data.to) {
      await db
        .delete(subscriptions)
        .where(eq(subscriptions.email, normalizeEmail(recipient)));
    }
  }

  return NextResponse.json({ received: true });
}
