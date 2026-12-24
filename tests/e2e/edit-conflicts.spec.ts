import { test, expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { createTestPost, resetDb, testDb } from "./db-helpers";
import { signInAs } from "./login-helper";
import { posts } from "../../lib/db/schema";

// Two tabs on one post stand in for desktop and phone (015-edit-conflicts).

function body(page: Page) {
  return page.locator('textarea[name="body"]');
}

async function save(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
}

// Headless pages are always "visible", so dispatch the event the editor
// listens for as if the tab had just been switched back to.
async function returnToTab(page: Page) {
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
}

// Filtered by text: Next's route announcer is also a role="alert".
function conflictBanner(page: Page) {
  return page.getByRole("alert").filter({ hasText: "changed on another device" });
}

async function storedBody(id: string) {
  const [row] = await testDb.select({ body: posts.body }).from(posts).where(eq(posts.id, id));
  return row.body;
}

test.describe("015-edit-conflicts", () => {
  test("a save from a stale tab is refused and writes nothing", async ({ browser }) => {
    await resetDb();
    const post = await createTestPost({ title: "Shared post", published: false });
    const context = await browser.newContext();
    const desktop = await context.newPage();
    await signInAs(desktop, "author", `/admin/posts/${post.id}/edit`);
    const phone = await context.newPage();
    await phone.goto(`/admin/posts/${post.id}/edit`);

    await body(desktop).fill("Written on desktop");
    await save(desktop);
    await expect(desktop.getByText("All changes saved")).toBeVisible();

    await body(phone).fill("Old text from the phone");
    await save(phone);
    await expect(conflictBanner(phone)).toBeVisible();
    await expect(phone.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    // The phone's text stays on screen so it can be copied.
    await expect(body(phone)).toHaveValue("Old text from the phone");
    expect(await storedBody(post.id)).toBe("Written on desktop");

    // The desktop tab, which made the latest save, keeps saving normally.
    await body(desktop).fill("Written on desktop, twice");
    await save(desktop);
    await expect(desktop.getByText("All changes saved")).toBeVisible();
    expect(await storedBody(post.id)).toBe("Written on desktop, twice");
    await context.close();
  });

  test("a clean tab picks up newer writing when it comes back into view", async ({
    browser,
  }) => {
    await resetDb();
    const post = await createTestPost({ title: "Shared post", published: false });
    const context = await browser.newContext();
    const desktop = await context.newPage();
    await signInAs(desktop, "author", `/admin/posts/${post.id}/edit`);
    const phone = await context.newPage();
    await phone.goto(`/admin/posts/${post.id}/edit`);

    await body(desktop).fill("Written on desktop");
    await save(desktop);
    await expect(desktop.getByText("All changes saved")).toBeVisible();

    // Re-fire until it lands: under load the phone tab may not be listening yet.
    await expect(async () => {
      await returnToTab(phone);
      await expect(body(phone)).toHaveValue("Written on desktop", { timeout: 1_000 });
    }).toPass();
    await expect(phone.getByText("Updated with changes from another device.")).toBeVisible();

    // Now current, so its own saves go through.
    await body(phone).fill("Written on desktop, photo added on phone");
    await save(phone);
    await expect(phone.getByText("All changes saved")).toBeVisible();
    expect(await storedBody(post.id)).toBe("Written on desktop, photo added on phone");
    await context.close();
  });

  test("a tab with unsaved changes is warned instead of overwritten", async ({ browser }) => {
    await resetDb();
    const post = await createTestPost({ title: "Shared post", published: false });
    const context = await browser.newContext();
    const desktop = await context.newPage();
    await signInAs(desktop, "author", `/admin/posts/${post.id}/edit`);
    const phone = await context.newPage();
    await phone.goto(`/admin/posts/${post.id}/edit`);

    await body(desktop).fill("Written on desktop");
    await save(desktop);
    await expect(desktop.getByText("All changes saved")).toBeVisible();

    await body(phone).fill("Typed on the phone");
    await returnToTab(phone);
    await expect(conflictBanner(phone)).toBeVisible();
    await expect(body(phone)).toHaveValue("Typed on the phone");

    phone.once("dialog", (dialog) => dialog.accept());
    await phone.getByRole("button", { name: "Load latest version" }).click();
    await expect(body(phone)).toHaveValue("Written on desktop");
    await expect(conflictBanner(phone)).toHaveCount(0);
    await context.close();
  });
});
