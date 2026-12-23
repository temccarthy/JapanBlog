import { test, expect } from "@playwright/test";
import { createTestPhoto, createTestPost, resetDb, testDb } from "./db-helpers";
import { signInAs } from "./login-helper";
import { posts } from "../../lib/db/schema";

// Regression test for a race where DraftCleanupWatcher's effect cleanup —
// meant to delete an abandoned empty draft on real unmount — also fires
// once on mount under React Strict Mode (on by default under `next dev`),
// which mounts/cleans-up/remounts every effect to prove it's idempotent.
// That synthetic cleanup used to schedule a real deleteIfEmptyDraft call;
// deleteIfEmptyDraft rechecks after a 3s grace period before actually
// deleting, so the test has to wait that out with the title still blank —
// exactly the "author is still reading the page before typing" case —
// rather than racing to publish first, which would pass regardless of
// whether the bug is present.
test.describe("T052: new post survives the Strict Mode draft-cleanup race", () => {
  test("publishing after pausing on a fresh draft still succeeds", async ({
    page,
  }) => {
    await resetDb();

    await signInAs(page, "author", "/admin");
    await page.getByRole("button", { name: "New post" }).click();
    await expect(page).toHaveURL(/\/admin\/posts\/.+\/edit/);

    // Outlasts deleteIfEmptyDraft's 3s grace period plus margin, so a
    // spurious delete scheduled by Strict Mode's synthetic unmount (the
    // bug) would have already landed before we type anything.
    await page.waitForTimeout(3500);

    const editUrl = page.url();
    await page.getByLabel("Title").fill("T052 fast publish");
    await page.getByRole("button", { name: "Publish" }).click();
    // A successful publish redirects to the post itself. Waiting for that
    // is the real signal the action finished: the "Publish" button is
    // already visible before the submit, so waiting on it proved nothing
    // and let the edit-page reload below race the action.
    await expect(page).toHaveURL(/\/posts\/[^/]+$/);

    await expect(
      page.getByText("This draft no longer exists"),
    ).not.toBeVisible();

    // Back on the edit page (re-fetched from the DB) and the public
    // timeline are the real proof the row survived and is now published.
    await page.goto(editUrl);
    await expect(
      page.getByText("This draft no longer exists"),
    ).not.toBeVisible();
    await expect(page.getByText(/^Published /)).toBeVisible();

    await page.goto("/");
    await expect(page.getByText("T052 fast publish")).toBeVisible();
  });
});

// 024 Part C: a photo makes a draft worth keeping even with no title.
test("cleanup deletes an empty draft but keeps an untitled one with a photo", async ({ page }) => {
  await resetDb();
  const empty = await createTestPost({ title: "", published: false });
  const withPhoto = await createTestPost({ title: "", published: false });
  await createTestPhoto({ postId: withPhoto.id });

  await signInAs(page, "author", "/admin");
  // The one that must survive goes first, so once the other is gone its own
  // cleanup has had at least as long to run.
  await page.request.post(`/api/drafts/${withPhoto.id}/cleanup`);
  await page.request.post(`/api/drafts/${empty.id}/cleanup`);

  const remaining = async () =>
    (await testDb.select({ id: posts.id }).from(posts)).map((row) => row.id);
  await expect.poll(remaining, { timeout: 15_000 }).toEqual([withPhoto.id]);
});
