import { test, expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { createTestPost, resetDb, testDb } from "./db-helpers";
import { editorReady, signInAs } from "./login-helper";
import { posts } from "../../lib/db/schema";

function body(page: Page) {
  return page.locator('textarea[name="body"]');
}

// Makes the server's replies look like they come from a newer deploy of the
// site, which is what Next.js checks before forcing a full page load.
async function deployNewVersion(page: Page, path: string) {
  await page.route(`**${path}*`, async (route) => {
    const response = await route.fetch({ maxRedirects: 0 });
    await route.fulfill({
      response,
      headers: { ...response.headers(), "x-nextjs-deployment-id": "newer-deploy" },
    });
  });
}

test("writing survives the page load a new deploy forces", async ({ page }) => {
  test.slow();
  await resetDb();
  const post = await createTestPost({ title: "Onsen", published: false });
  const path = `/admin/posts/${post.id}/edit`;
  await signInAs(page, "author", path);

  await deployNewVersion(page, path);
  await body(page).fill("Before the deploy.");

  // "Stay on page": the browser keeps the old page, and Next's router with it.
  const asked = page.waitForEvent("dialog");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();

  await body(page).fill("Before the deploy. After choosing to stay.");

  // Save can't finish on this page any more, so it offers a way out.
  await page.unroute(`**${path}*`);
  await page.getByRole("button", { name: "Reload", exact: true }).click({ timeout: 30_000 });
  await editorReady(page);

  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(body(page)).toHaveValue("Before the deploy. After choosing to stay.");

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("All changes saved")).toBeVisible();
  const [row] = await testDb.select({ body: posts.body }).from(posts).where(eq(posts.id, post.id));
  expect(row.body).toBe("Before the deploy. After choosing to stay.");
});
