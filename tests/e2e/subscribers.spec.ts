import { test, expect } from "@playwright/test";
import { eq } from "drizzle-orm";
import { createTestSubscription, resetDb, testDb } from "./db-helpers";
import { signInAs } from "./login-helper";
import { subscriptions } from "../../lib/db/schema";

// 024-architecture-deepening-2 Part B.
test("changing a subscriber to an email already in use says so plainly", async ({ page }) => {
  await resetDb();
  const mom = await createTestSubscription({ email: "mom@example.com" });
  await createTestSubscription({ email: "dave@example.com" });

  await signInAs(page, "author", "/admin/subscriptions");
  // Found through its menu button, whose name keeps the saved address while
  // the field is edited.
  const row = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Actions for mom@example.com" }) });
  await row.locator('input[name="email"]').fill("Dave@example.com");
  await row.getByRole("button", { name: "Save" }).click();

  await expect(row.getByRole("alert")).toHaveText("That email is already subscribed.");
  const [unchanged] = await testDb
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.id, mom.id));
  expect(unchanged.email).toBe("mom@example.com");
});

test("the fourth ask for a fresh link is told to wait", async ({ page }) => {
  await resetDb();

  async function ask() {
    await page.goto("/subscriptions/manage?token=does-not-exist");
    // Not subscribed, so no email is attempted.
    await page.getByPlaceholder("you@example.com").fill("nobody@example.com");
    await page.getByRole("button", { name: "Send me a link" }).click();
  }

  for (let i = 0; i < 3; i++) {
    await ask();
    await expect(page.getByText("If that address is subscribed")).toBeVisible();
  }
  await ask();
  await expect(page.locator("form").getByRole("alert")).toHaveText(
    "You're submitting this too quickly — please wait a few minutes and try again.",
  );
});
