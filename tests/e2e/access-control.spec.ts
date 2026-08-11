import { test, expect } from "@playwright/test";
import { createTestPost, resetDb } from "./db-helpers";
import { loginAs } from "./login-helper";
import { AUTHOR_PASSWORD, READER_PASSWORD } from "./fixtures";

test.describe("T045: unauthenticated access redirects to /login", () => {
  test("/, a post, and /admin* all redirect", async ({ page }) => {
    await resetDb();
    const post = await createTestPost({ title: "T045 post", published: true });

    for (const path of ["/", `/posts/${post.id}`, "/admin", "/admin/new"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\?next=/);
    }
  });
});

test.describe("T046: wrong password is rejected", () => {
  test("shows an error and does not grant access", async ({ page }) => {
    await loginAs(page, "definitely-not-the-right-password");
    await expect(page.getByText("Incorrect password.")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("T047: reader password grants reader access only", () => {
  test("reads the timeline but /admin* stays blocked", async ({ page }) => {
    await loginAs(page, READER_PASSWORD, "/");
    await expect(page).toHaveURL("/");

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
  });
});

test.describe("T048: author password grants full access", () => {
  test("reaches both reader and admin routes", async ({ page }) => {
    await loginAs(page, AUTHOR_PASSWORD, "/");
    await expect(page).toHaveURL("/");

    await page.goto("/admin");
    await expect(page).toHaveURL("/admin");
    await expect(page.getByRole("heading", { name: "Posts" })).toBeVisible();
  });
});
