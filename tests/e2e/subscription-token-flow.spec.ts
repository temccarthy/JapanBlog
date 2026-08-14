import { test, expect } from "@playwright/test";
import { createTestSubscription, resetDb, testDb } from "./db-helpers";
import { subscriptions } from "../../lib/db/schema";
import { eq } from "drizzle-orm";

// These routes are the two exceptions to the site's normal password gate
// (proxy.ts) — reachable from an emailed link with no live session, the
// management token itself is the entire credential (003-subscriptions/
// plan.md §3). Covered here rather than left to manual-only checking
// because that auth-bypass shape is a security-relevant path, same
// category as the password gate itself.

test.describe("T046: subscription confirm via token", () => {
  test("a valid token confirms the subscription", async ({ page }) => {
    await resetDb();
    const sub = await createTestSubscription({ confirmed: false });

    await page.goto(`/subscriptions/confirm?token=${sub.managementToken}`);
    await expect(page.getByText("You're subscribed!")).toBeVisible();

    const [updated] = await testDb
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, sub.id));
    expect(updated.confirmedAt).not.toBeNull();
  });

  test("an unknown token shows a generic message, not a crash", async ({ page }) => {
    await resetDb();

    await page.goto("/subscriptions/confirm?token=does-not-exist");
    await expect(page.getByText("This link isn't valid")).toBeVisible();
  });

  test("reaches the page with no live session at all", async ({ browser }) => {
    await resetDb();
    const sub = await createTestSubscription({ confirmed: false });

    // A fresh context with no cookies — simulates opening the emailed
    // link on a device that was never logged into this site.
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(`/subscriptions/confirm?token=${sub.managementToken}`);
    await expect(page.getByText("You're subscribed!")).toBeVisible();
    await context.close();
  });
});

test.describe("T046: subscription manage via token", () => {
  test("shows the current frequency and allows changing it", async ({ page }) => {
    await resetDb();
    const sub = await createTestSubscription({ frequency: "immediate" });

    await page.goto(`/subscriptions/manage?token=${sub.managementToken}`);
    await expect(
      page.getByRole("radio", { name: "Email me for every post" }),
    ).toBeChecked();

    await page.getByRole("radio", { name: "Weekly digest" }).check();
    await page.getByRole("button", { name: "Save preference" }).click();
    await expect(page.getByText("Saved.")).toBeVisible();

    const [updated] = await testDb
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, sub.id));
    expect(updated.frequency).toBe("weekly");
  });

  test("unsubscribing deletes the row", async ({ page }) => {
    await resetDb();
    const sub = await createTestSubscription({});

    await page.goto(`/subscriptions/manage?token=${sub.managementToken}`);
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Unsubscribe" }).click();
    await expect(page.getByText("You've been unsubscribed.")).toBeVisible();

    const remaining = await testDb
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, sub.id));
    expect(remaining.length).toBe(0);
  });

  test("an unknown token offers the resend-my-link form instead of crashing", async ({
    page,
  }) => {
    await resetDb();

    await page.goto("/subscriptions/manage?token=does-not-exist");
    await expect(page.getByText("This link isn't valid")).toBeVisible();
    await expect(page.getByPlaceholder("you@example.com")).toBeVisible();
  });
});
