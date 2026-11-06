import { test, expect } from "@playwright/test";
import { createTestGallery, createTestPhoto, createTestPost, resetDb } from "./db-helpers";
import { loginAs } from "./login-helper";
import { AUTHOR_PASSWORD, READER_PASSWORD } from "./fixtures";

test.describe("014-pinned-galleries", () => {
  test("pinning moves a gallery to the top with a badge", async ({ page }) => {
    await resetDb();
    await createTestGallery({ title: "Old gallery" });
    // Created second, so it is the newest and leads the list until a pin.
    await createTestGallery({ title: "Newest gallery" });

    await loginAs(page, AUTHOR_PASSWORD, "/galleries");
    await expect(page.getByRole("listitem").first()).toContainText("Newest gallery");
    await expect(page.getByText("Pinned", { exact: true })).toHaveCount(0);

    await page.goto("/admin?kind=gallery");
    const row = page.getByRole("listitem").filter({ hasText: "Old gallery" });
    await row.getByRole("button", { name: /More actions/ }).click();
    await row.getByRole("button", { name: "Pin gallery" }).click();
    await expect(row.getByText(/^Pinned · /)).toBeVisible();

    await page.goto("/galleries");
    await expect(page.getByRole("listitem").first()).toContainText("Old gallery");
    await expect(page.getByText("Pinned", { exact: true })).toHaveCount(1);

    // Readers see the pin too.
    await page.context().clearCookies();
    await loginAs(page, READER_PASSWORD, "/galleries");
    await expect(page.getByRole("listitem").first()).toContainText("Old gallery");

    // Unpinning restores date order.
    await page.context().clearCookies();
    await loginAs(page, AUTHOR_PASSWORD, "/admin?kind=gallery");
    await row.getByRole("button", { name: /More actions/ }).click();
    await row.getByRole("button", { name: "Unpin gallery" }).click();
    // Let the action finish before navigating away and cancelling it.
    await expect(row.getByText(/^Pinned · /)).toHaveCount(0);
    await page.goto("/galleries");
    await expect(page.getByRole("listitem").first()).toContainText("Newest gallery");
  });

  test("the gallery editor's picker offers other galleries' photos, not its own", async ({
    page,
  }) => {
    await resetDb();
    const source = await createTestGallery({ title: "Source gallery" });
    await createTestPhoto({ postId: source.id });
    const target = await createTestGallery({ title: "Target gallery", published: false });
    await createTestPhoto({ postId: target.id });

    await loginAs(page, AUTHOR_PASSWORD, `/admin/posts/${target.id}/edit`);
    await page.getByRole("button", { name: "Pull from an existing post or gallery" }).click();
    await expect(page.getByText("Source gallery")).toBeVisible();
    await expect(page.getByText("Gallery", { exact: true })).toBeVisible();
    await expect(page.getByText("Target gallery")).toHaveCount(0);
  });

  test("a post editor's picker offers galleries and other posts, not itself", async ({
    page,
  }) => {
    await resetDb();
    const gallery = await createTestGallery({ title: "Source gallery" });
    await createTestPhoto({ postId: gallery.id });
    const other = await createTestPost({ title: "Other post" });
    await createTestPhoto({ postId: other.id });
    const target = await createTestPost({ title: "Target post", published: false });
    await createTestPhoto({ postId: target.id });

    await loginAs(page, AUTHOR_PASSWORD, `/admin/posts/${target.id}/edit`);
    await page.getByRole("button", { name: "Pull from an existing post or gallery" }).click();
    await expect(page.getByText("Source gallery")).toBeVisible();
    await expect(page.getByText("Other post")).toBeVisible();
    await expect(page.getByText("Target post", { exact: true })).toHaveCount(0);
  });
});
