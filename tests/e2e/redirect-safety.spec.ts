import { test, expect } from "@playwright/test";
import { createTestPost, resetDb } from "./db-helpers";
import { loginAs } from "./login-helper";
import { READER_PASSWORD } from "./fixtures";

test.describe("T049: shared post link redirects back to that exact path after login", () => {
  test("login?next=<post path> lands back on the post", async ({ page }) => {
    await resetDb();
    const post = await createTestPost({ title: "T049 post", published: true });
    const postPath = `/posts/${post.id}`;

    await page.goto(postPath);
    await expect(page).toHaveURL(`/login?next=${encodeURIComponent(postPath)}`);

    await page.fill('input[name="password"]', READER_PASSWORD);
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(postPath);
    await expect(page.getByRole("heading", { name: "T049 post" })).toBeVisible();
  });
});

test.describe("T050: open-redirect guard rejects off-site next payloads", () => {
  const payloads = ["https://evil.com", "//evil.com", "/\\evil.com"];

  for (const payload of payloads) {
    test(`next=${payload} does not redirect off-site`, async ({ page }) => {
      await loginAs(page, READER_PASSWORD, payload);

      // Never navigates to evil.com — falls back to "/" since the payload
      // fails the origin-comparison check (lib/safe-redirect.ts).
      await expect(page).toHaveURL("/");
      expect(page.url()).not.toContain("evil.com");
    });
  }
});
