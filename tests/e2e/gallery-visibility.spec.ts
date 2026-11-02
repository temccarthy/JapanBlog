import { test, expect } from "@playwright/test";
import { createTestGallery, createTestPost, resetDb } from "./db-helpers";
import { loginAs } from "./login-helper";
import { AUTHOR_PASSWORD, READER_PASSWORD } from "./fixtures";

test.describe("010-galleries: gallery visibility", () => {
  test("404s for a reader and is absent from the galleries list", async ({
    page,
  }) => {
    await resetDb();
    const gallery = await createTestGallery({
      title: "Unpublished gallery",
      published: false,
    });

    await loginAs(page, READER_PASSWORD, "/galleries");
    await expect(page).toHaveURL("/galleries");
    await expect(page.getByText("Unpublished gallery")).not.toBeVisible();

    const response = await page.goto(`/galleries/${gallery.id}`);
    expect(response?.status()).toBe(404);
  });

  test("renders as a preview for the author", async ({ page }) => {
    await resetDb();
    const gallery = await createTestGallery({
      title: "Unpublished gallery (author view)",
      published: false,
    });

    await loginAs(page, AUTHOR_PASSWORD, `/galleries/${gallery.id}`);
    await expect(page).toHaveURL(`/galleries/${gallery.id}`);
    await expect(page.getByText("Preview — not yet published.")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Unpublished gallery (author view)" }),
    ).toBeVisible();
  });

  test("a published gallery 404s under /posts/ and a post 404s under /galleries/", async ({
    page,
  }) => {
    await resetDb();
    const gallery = await createTestGallery({ title: "Cross-kind gallery" });
    const post = await createTestPost({ title: "Cross-kind post" });

    await loginAs(page, READER_PASSWORD, "/");

    const galleryUnderPosts = await page.goto(`/posts/${gallery.id}`);
    expect(galleryUnderPosts?.status()).toBe(404);

    const postUnderGalleries = await page.goto(`/galleries/${post.id}`);
    expect(postUnderGalleries?.status()).toBe(404);
  });
});

test.describe("013-scheduled-posts: scheduled gallery visibility", () => {
  test("a scheduled gallery is hidden from a reader on the list and by direct link", async ({
    page,
  }) => {
    await resetDb();
    const gallery = await createTestGallery({
      title: "Scheduled gallery",
      published: false,
      scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    await loginAs(page, READER_PASSWORD, "/galleries");
    await expect(page.getByText("Scheduled gallery")).not.toBeVisible();

    const response = await page.goto(`/galleries/${gallery.id}`);
    expect(response?.status()).toBe(404);
  });
});
