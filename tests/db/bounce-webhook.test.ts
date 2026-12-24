import { NextRequest } from "next/server";
import { Webhook } from "svix";
import { beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/webhooks/resend/route";
import { listSubscribers } from "@/lib/subscribers";
import { helpers, startClean } from "./helpers";

beforeEach(async () => {
  await startClean();
  await helpers.createTestSubscription({ email: "reader@example.test" });
  await helpers.createTestSubscription({ email: "other@example.test" });
});

// Resend's request: the event, signed the way svix signs it.
function bounce(type: "Permanent" | "Transient", secret = process.env.RESEND_WEBHOOK_SECRET!) {
  const payload = JSON.stringify({
    type: "email.bounced",
    // Capitals: the address is matched however Resend writes it.
    data: { to: ["Reader@Example.test"], bounce: { type } },
  });
  const id = "msg_test";
  const now = new Date();
  return POST(
    new NextRequest("https://site.example.test/api/webhooks/resend", {
      method: "POST",
      body: payload,
      headers: {
        "svix-id": id,
        "svix-timestamp": String(Math.floor(now.getTime() / 1000)),
        "svix-signature": new Webhook(secret).sign(id, now, payload),
      },
    }),
  );
}

const emails = async () => (await listSubscribers()).map((row) => row.email).sort();
const both = ["other@example.test", "reader@example.test"];

describe("the bounce webhook", () => {
  it("removes the subscriber whose address permanently bounced", async () => {
    expect((await bounce("Permanent")).status).toBe(200);
    expect(await emails()).toEqual(["other@example.test"]);
  });

  it("keeps them after a temporary bounce", async () => {
    expect((await bounce("Transient")).status).toBe(200);
    expect(await emails()).toEqual(both);
  });

  it("changes nothing for a forged request", async () => {
    const forged = `whsec_${Buffer.from("someone-else's secret").toString("base64")}`;
    expect((await bounce("Permanent", forged)).status).toBe(401);
    expect(await emails()).toEqual(both);
  });
});
