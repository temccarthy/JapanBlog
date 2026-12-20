import { describe, expect, it } from "vitest";
import { describeEmailStatus } from "@/lib/email-status";
import { publishSubject } from "@/lib/publish-subject";

const RESEND_EVENTS = [
  "bounced", "canceled", "clicked", "complained", "delivered",
  "delivery_delayed", "failed", "opened", "queued", "scheduled", "sent",
  "suppressed",
];

describe("describeEmailStatus", () => {
  it("maps every Resend event to a label", () => {
    for (const event of RESEND_EVENTS) {
      const { label } = describeEmailStatus(event);
      expect(label, event).not.toBe(event);
      expect(label.length).toBeGreaterThan(0);
    }
  });

  it("marks delivered green and bounced/suppressed red", () => {
    expect(describeEmailStatus("delivered").tone).toBe("success");
    expect(describeEmailStatus("bounced").tone).toBe("danger");
    expect(describeEmailStatus("suppressed").tone).toBe("danger");
  });

  it("falls back to a readable label for an unknown event", () => {
    expect(describeEmailStatus("some_new_event").label).toBe("some new event");
  });
});

describe("publishSubject", () => {
  const content = { title: "Ramen", kind: "post" as const };
  it("prefixes [Test] only for a test", () => {
    expect(publishSubject(content)).toBe("Ramen — a new post from Tim goes to Japan");
    expect(publishSubject(content, true)).toBe("[Test] Ramen — a new post from Tim goes to Japan");
  });
});
