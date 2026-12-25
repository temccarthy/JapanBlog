import { test, expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { createTestPost, resetDb, testDb } from "./db-helpers";
import { signInAs } from "./login-helper";
import { posts } from "../../lib/db/schema";

// 026-offline-editing. Autosave runs every ten seconds, and so does the check
// for a connection, so these waits are longer than the default.
const SAVED_BY_ITSELF = { timeout: 40_000 };

const body = (page: Page) => page.locator('textarea[name="body"]');
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function stored(id: string) {
  const [row] = await testDb.select().from(posts).where(eq(posts.id, id));
  return row;
}

async function openDraft(page: Page) {
  await resetDb();
  const post = await createTestPost({ title: "Ferry", published: false });
  const path = `/admin/posts/${post.id}/edit`;
  await signInAs(page, "author", path);
  return { id: post.id, path };
}

test("writing done offline is saved once back online", async ({ page, context }) => {
  test.slow();
  const { id } = await openDraft(page);
  await expect(page.getByPlaceholder("Search for a place…")).toBeEnabled();

  await context.setOffline(true);
  await expect(page.getByText("Offline. Will save when you're back online.")).toBeVisible();
  for (const name of ["Save", "Publish", "Schedule", "Delete post", "Add photos"]) {
    await expect(button(page, name)).toBeDisabled();
  }
  await expect(page.getByPlaceholder("No search offline")).toBeDisabled();

  await body(page).fill("Written at sea.");
  // Longer than the autosave interval.
  await page.waitForTimeout(12_000);
  await expect(body(page)).toHaveValue("Written at sea.");
  await body(page).fill("Written at sea. And more.");

  // Leaving is warned about, and declining keeps the editor.
  let warning = "";
  page.once("dialog", (dialog) => {
    warning = dialog.message();
    void dialog.dismiss();
  });
  await page.getByRole("link", { name: "Back to admin" }).click();
  expect(warning).toContain("You're offline");
  await expect(body(page)).toHaveValue("Written at sea. And more.");
  expect((await stored(id)).body).toBe("");

  await context.setOffline(false);
  await expect(page.getByText("All changes saved")).toBeVisible(SAVED_BY_ITSELF);
  expect((await stored(id)).body).toBe("Written at sea. And more.");
  await expect(button(page, "Publish")).toBeEnabled();
});

test("a Publish that can't reach the site is not tried again", async ({ page }) => {
  test.slow();
  const { id } = await openDraft(page);
  await body(page).fill("Written at sea.");

  // The browser still believes it is online, as on Wi-Fi that doesn't work.
  await page.route("**/*", (route) => route.abort());
  await button(page, "Publish").click();
  await expect(page.getByText("Couldn't reach the site")).toBeVisible();
  await expect(page.getByText("Offline. Will save when you're back online.")).toBeVisible();
  await body(page).fill("Written at sea. And more.");

  await page.unroute("**/*");
  await expect(page.getByText("All changes saved")).toBeVisible(SAVED_BY_ITSELF);
  const row = await stored(id);
  expect(row.body).toBe("Written at sea. And more.");
  expect(row.publishedAt).toBeNull();
});

// Lets the next save reach the site, but drops its reply.
async function loseNextReply(page: Page, path: string, text: string) {
  let lost = false;
  await page.route(`**${path}*`, async (route) => {
    if (lost || !route.request().postData()?.includes(text)) return route.fallback();
    lost = true;
    await route.fetch({ maxRedirects: 0 });
    await route.abort();
  });
}

const conflictBanner = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "changed on another device" });

test("a save whose reply was lost doesn't read as another device's", async ({ page }) => {
  test.slow();
  const { id, path } = await openDraft(page);

  await loseNextReply(page, path, "Written at sea.");
  await body(page).fill("Written at sea.");
  await button(page, "Save").click();
  await expect(page.getByText("Couldn't save. Trying again.")).toBeVisible();
  expect((await stored(id)).body).toBe("Written at sea.");

  await body(page).fill("Written at sea. And more.");
  // Coming back to the tab checks for another device's changes.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  await expect(page.getByText("All changes saved")).toBeVisible(SAVED_BY_ITSELF);
  await expect(conflictBanner(page)).toHaveCount(0);
  expect((await stored(id)).body).toBe("Written at sea. And more.");
});

test("a Publish that went through before its reply was lost shows as published", async ({
  page,
}) => {
  test.slow();
  const { id, path } = await openDraft(page);
  await page.getByLabel("Don't notify subscribers").check();

  await loseNextReply(page, path, "Written at sea.");
  await body(page).fill("Written at sea.");
  await button(page, "Publish").click();
  await expect(page.getByText("Couldn't reach the site")).toBeVisible();

  await expect(button(page, "Publish")).toHaveCount(0, SAVED_BY_ITSELF);
  await expect(page.getByText("Couldn't reach the site")).toHaveCount(0);
  await expect(conflictBanner(page)).toHaveCount(0);
  const row = await stored(id);
  expect(row.publishedAt).not.toBeNull();
  expect(row.skipNotification).toBe(true);
});
