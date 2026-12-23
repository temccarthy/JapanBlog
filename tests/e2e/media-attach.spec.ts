import { test, expect } from "@playwright/test";
import { eq } from "drizzle-orm";
import { createTestPost, resetDb, testDb } from "./db-helpers";
import { signInAs } from "./login-helper";
import { postMedia, posts, videos } from "../../lib/db/schema";

// 017-architecture-deepening Part A: every attach source shares one
// attach-once rule. Pasting the same YouTube link twice must not add the
// video to the post twice. attachVideo makes no network call, so this runs
// offline.
test.describe("017 media attachments", () => {
  test("pasting the same YouTube link twice attaches it once", async ({ page }) => {
    await resetDb();
    const post = await createTestPost({ title: "Video dedup", published: false });
    await signInAs(page, "author", `/admin/posts/${post.id}/edit`);

    const linkBox = page.getByLabel("YouTube or image link");
    // Scoped to the sortable tile grid: the page has a second "Delete video"
    // button per item outside it, which isn't what this test counts.
    const tiles = page.locator('[aria-roledescription="sortable"]');
    const deleteButtons = tiles.getByRole("button", { name: "Delete video" });

    for (let i = 0; i < 2; i++) {
      await linkBox.fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
      await page.getByRole("button", { name: "Add", exact: true }).click();
      await expect(deleteButtons.first()).toBeVisible();
      // The add finished once the box is cleared and the button idles.
      await expect(page.getByRole("button", { name: "Add", exact: true })).toBeVisible();
      await expect(linkBox).toHaveValue("");
    }

    await expect(deleteButtons).toHaveCount(1);
    const rows = await testDb.select().from(postMedia).where(eq(postMedia.postId, post.id));
    expect(rows).toHaveLength(1);
  });

  // 024 Part C: the video's row is stored before it's attached, so a failed
  // attach used to leave it behind, used by nothing.
  test("adding to a post that was just deleted leaves no video behind", async ({ page }) => {
    await resetDb();
    const post = await createTestPost({ title: "Deleted meanwhile", published: false });
    await signInAs(page, "author", `/admin/posts/${post.id}/edit`);
    const linkBox = page.getByLabel("YouTube or image link");
    await expect(linkBox).toBeVisible();

    await testDb.delete(posts).where(eq(posts.id, post.id));
    await linkBox.fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    const added = page.waitForResponse((r) => r.request().method() === "POST");
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await added;

    // The refused attach gives its error in the editor.
    await expect(page.getByRole("button", { name: "Add", exact: true })).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: /./ }).first()).toBeVisible();
    expect(await testDb.select().from(videos)).toHaveLength(0);
  });
});
