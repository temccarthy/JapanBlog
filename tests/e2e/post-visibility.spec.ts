import { test, expect } from "@playwright/test";
import { createTestPost, resetDb } from "./db-helpers";
import { loginAs } from "./login-helper";
import { AUTHOR_PASSWORD, READER_PASSWORD } from "./fixtures";

test.describe("T051: unpublished post visibility", () => {
  test("404s for a reader and is absent from the timeline", async ({
    page,
  }) => {
    await resetDb();
    const post = await createTestPost({
      title: "T051 unpublished post",
      published: false,
    });

    await loginAs(page, READER_PASSWORD, "/");
    await expect(page).toHaveURL("/");
    await expect(page.getByText("T051 unpublished post")).not.toBeVisible();

    const response = await page.goto(`/posts/${post.id}`);
    expect(response?.status()).toBe(404);
  });

  test("renders as a preview for the author", async ({ page }) => {
    await resetDb();
    const post = await createTestPost({
      title: "T051 unpublished post (author view)",
      published: false,
    });

    await loginAs(page, AUTHOR_PASSWORD, `/posts/${post.id}`);
    await expect(page).toHaveURL(`/posts/${post.id}`);
    await expect(page.getByText("Preview — not yet published.")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "T051 unpublished post (author view)" }),
    ).toBeVisible();
  });
});
