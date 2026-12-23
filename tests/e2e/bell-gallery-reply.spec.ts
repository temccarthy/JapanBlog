import { test, expect } from "@playwright/test";
import { createTestComment, createTestGallery, resetDb } from "./db-helpers";
import { signInAs } from "./login-helper";

// 024-architecture-deepening-2 Part A: the bell used to send every reply to
// /posts/<id>, which 404s for a gallery.
test("tapping a gallery reply in the bell opens it on the gallery", async ({ page }) => {
  await resetDb();
  const gallery = await createTestGallery({ title: "Harbour lights" });
  const reply = await createTestComment({
    postId: gallery.id,
    authorName: "Mom",
    body: "What a view",
  });

  await signInAs(page, "author", "/");
  await page.getByRole("button", { name: "1 unread comment" }).click();
  await page.getByRole("link", { name: /What a view/ }).click();

  await expect(page).toHaveURL(`/galleries/${gallery.id}#comment-${reply.id}`);
  await expect(page.locator(`#comment-${reply.id}`)).toBeInViewport();
  await expect(page.locator(`#comment-${reply.id}`)).toContainText("What a view");
});
