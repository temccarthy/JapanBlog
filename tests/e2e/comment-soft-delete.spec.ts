import { test, expect } from "@playwright/test";
import { createTestComment, createTestPost, resetDb } from "./db-helpers";
import { loginAs } from "./login-helper";
import { AUTHOR_PASSWORD } from "./fixtures";

// Covers 005-threading/plan.md §3's delete branching: a comment with
// replies is soft-deleted ("[deleted]", replies stay), a comment with none
// is removed entirely. Not unit-testable — deleteComment is a Server
// Action that needs a real Next.js request context (getSession() calls
// cookies()), so this is the only automated coverage of that branch;
// 002-replies/plan.md originally called this out of scope for E2E, revised
// after this exact behavior took real back-and-forth to verify manually.
test.describe("comment soft-delete on replies", () => {
  test("deleting a comment with replies shows [deleted] and keeps replies visible", async ({
    page,
  }) => {
    await resetDb();
    const post = await createTestPost({ title: "Soft-delete test post" });
    const parent = await createTestComment({
      postId: post.id,
      authorName: "Parent Author",
      body: "Parent body",
    });
    await createTestComment({
      postId: post.id,
      parentId: parent.id,
      authorName: "Reply Author",
      body: "Reply body",
    });

    await loginAs(page, AUTHOR_PASSWORD, `/posts/${post.id}`);
    await expect(page.getByText("Parent Author")).toBeVisible();

    page.once("dialog", (d) => d.accept());
    await page
      .locator('[id^="comment-"]')
      .filter({ hasText: "Parent Author" })
      .getByRole("button", { name: "Delete" })
      .click();

    await expect(page.getByText("[deleted]").first()).toBeVisible();
    await expect(page.getByText("Parent Author")).not.toBeVisible();
    await expect(page.getByText("Reply Author")).toBeVisible();
    await expect(page.getByText("Reply body")).toBeVisible();
  });

  test("deleting a comment with no replies removes it entirely", async ({
    page,
  }) => {
    await resetDb();
    const post = await createTestPost({ title: "Hard-delete test post" });
    await createTestComment({
      postId: post.id,
      authorName: "Lonely Author",
      body: "Lonely body",
    });

    await loginAs(page, AUTHOR_PASSWORD, `/posts/${post.id}`);
    await expect(page.getByText("Lonely Author")).toBeVisible();

    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Delete" }).click();

    await expect(page.getByText("Lonely Author")).not.toBeVisible();
    await expect(page.getByText("[deleted]")).not.toBeVisible();
    await expect(page.getByText("No comments yet.")).toBeVisible();
  });

  test("a [deleted] comment whose reply is later removed can itself be deleted", async ({
    page,
  }) => {
    await resetDb();
    const post = await createTestPost({ title: "Orphaned soft-delete test post" });
    const parent = await createTestComment({
      postId: post.id,
      authorName: "Parent Author",
      body: "Parent body",
    });
    await createTestComment({
      postId: post.id,
      parentId: parent.id,
      authorName: "Reply Author",
      body: "Reply body",
    });

    await loginAs(page, AUTHOR_PASSWORD, `/posts/${post.id}`);

    // Delete the parent first — it has a reply, so it soft-deletes to
    // "[deleted]" instead of disappearing.
    page.once("dialog", (d) => d.accept());
    await page
      .locator('[id^="comment-"]')
      .filter({ hasText: "Parent Author" })
      .getByRole("button", { name: "Delete" })
      .click();
    await expect(page.getByText("[deleted]").first()).toBeVisible();

    // Delete the reply too, leaving the "[deleted]" parent childless.
    page.once("dialog", (d) => d.accept());
    await page
      .locator('[id^="comment-"]')
      .filter({ hasText: "Reply Author" })
      .getByRole("button", { name: "Delete" })
      .click();
    await expect(page.getByText("Reply Author")).not.toBeVisible();

    // The now-childless "[deleted]" comment should still offer a Delete
    // button, and clicking it should remove it entirely this time.
    await expect(page.getByText("[deleted]").first()).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Delete" }).click();

    await expect(page.getByText("[deleted]").first()).not.toBeVisible();
    await expect(page.getByText("No comments yet.")).toBeVisible();
  });
});
