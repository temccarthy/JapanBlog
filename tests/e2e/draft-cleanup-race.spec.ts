import { test, expect } from "@playwright/test";
import { resetDb } from "./db-helpers";
import { loginAs } from "./login-helper";
import { AUTHOR_PASSWORD } from "./fixtures";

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

    await loginAs(page, AUTHOR_PASSWORD, "/admin");
    await page.getByRole("button", { name: "New post" }).click();
    await expect(page).toHaveURL(/\/admin\/posts\/.+\/edit/);

    // Outlasts deleteIfEmptyDraft's 3s grace period plus margin, so a
    // spurious delete scheduled by Strict Mode's synthetic unmount (the
    // bug) would have already landed before we type anything.
    await page.waitForTimeout(3500);

    await page.getByLabel("Title").fill("T052 fast publish");
    await page.getByRole("button", { name: "Publish" }).click();
    // isPublished is a server-fetched prop, so the button's own label
    // doesn't flip after success — pending resolving back to "Publish"
    // (rather than staying on "Publishing…") is the client-side signal
    // the submission finished.
    await expect(page.getByRole("button", { name: "Publish" })).toBeVisible();

    await expect(
      page.getByText("This draft no longer exists"),
    ).not.toBeVisible();

    // publishedAt is a server-fetched prop, not part of the action's
    // returned state, so the edit page's own UI won't reflect the publish
    // — a reload (re-fetching from the DB) and the public timeline are
    // the real proof the row survived and is now published.
    await page.reload();
    await expect(
      page.getByText("This draft no longer exists"),
    ).not.toBeVisible();
    await expect(page.getByText(/^Published /)).toBeVisible();

    await page.goto("/");
    await expect(page.getByText("T052 fast publish")).toBeVisible();
  });
});
