import { test, expect } from "@playwright/test";
import { createTestPost, resetDb } from "./db-helpers";
import { loginAs } from "./login-helper";
import { expectNotFoundPage } from "./not-found-helper";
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

    await page.goto(`/posts/${post.id}`);
    await expectNotFoundPage(page);
    // 019: the tab title must not leak the draft's title either.
    expect(await page.title()).not.toContain("T051 unpublished post");
  });

  test("a published post's tab title carries its own title", async ({ page }) => {
    await resetDb();
    const post = await createTestPost({ title: "T051 published post", published: true });

    await loginAs(page, READER_PASSWORD, `/posts/${post.id}`);
    await expect(page).toHaveTitle("T051 published post · Tim goes to Japan");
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

test.describe("013-scheduled-posts: scheduled draft visibility", () => {
  test("a scheduled draft is hidden from a reader on the timeline and by direct link", async ({
    page,
  }) => {
    await resetDb();
    const post = await createTestPost({
      title: "Scheduled and hidden",
      published: false,
      scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    await loginAs(page, READER_PASSWORD, "/");
    await expect(page.getByText("Scheduled and hidden")).not.toBeVisible();

    await page.goto(`/posts/${post.id}`);
    await expectNotFoundPage(page);
  });
});
