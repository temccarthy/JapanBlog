import { test, expect } from "@playwright/test";
import { eq } from "drizzle-orm";
import { photos } from "../../lib/db/schema";
import { createTestPhoto, createTestPost, resetDb, testDb } from "../e2e/db-helpers";
import { READER_PASSWORD } from "../e2e/fixtures";

// The path family takes: sign in on a phone, open a post, look at a photo,
// leave a reply.
test("a reader opens a post, views its photo and replies", async ({ page }) => {
  await resetDb();
  const post = await createTestPost({ title: "A day at the harbour" });
  const photo = await createTestPhoto({ postId: post.id });
  // An image the site serves itself, so it really loads.
  await testDb
    .update(photos)
    .set({ blobUrl: "/relakkuma.jpg", thumbUrl: null })
    .where(eq(photos.id, photo.id));

  await page.goto("/");
  await page.locator('input[name="password"]').fill(READER_PASSWORD);
  await page.getByRole("button", { name: "Enter" }).tap();
  await expect(page).toHaveURL("/");

  await page.getByRole("link", { name: /A day at the harbour/ }).first().tap();
  await expect(page).toHaveURL(`/posts/${post.id}`);

  const viewer = page.getByRole("dialog", { name: "Photo viewer" });
  // Tried again if the tap lands before the page is ready for it.
  await expect(async () => {
    await page.getByRole("button", { name: "View photo fullscreen" }).tap();
    await expect(viewer).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await expect
    .poll(() =>
      viewer.locator("img").first().evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await viewer.getByRole("button", { name: "Close" }).tap();
  await expect(viewer).toBeHidden();

  await page.locator('input[name="authorName"]').fill("Grandma");
  await page.locator('textarea[name="body"]').fill("What a lovely day!");
  await page.getByRole("button", { name: "Post reply" }).tap();
  await expect(page.getByText("What a lovely day!")).toBeVisible();
});
