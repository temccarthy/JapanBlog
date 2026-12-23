import { test, expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { createTestPost, resetDb, testDb } from "./db-helpers";
import { signInAs } from "./login-helper";
import { postLocations, posts } from "../../lib/db/schema";

// 024-architecture-deepening-2 Part D: a location without a name used to
// stop the whole post from saving.

const NOTE = "Add a name to save this location.";

async function save(page: Page) {
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("All changes saved")).toBeVisible();
}

const storedLocations = (postId: string) =>
  testDb.select().from(postLocations).where(eq(postLocations.postId, postId));

async function storedPost(id: string) {
  const [row] = await testDb.select().from(posts).where(eq(posts.id, id));
  return row;
}

test("an unnamed location doesn't stop writing from saving, but does stop Publish", async ({
  page,
}) => {
  await resetDb();
  const post = await createTestPost({ title: "Somewhere", published: false });
  await signInAs(page, "author", `/admin/posts/${post.id}/edit`);

  await page.getByRole("button", { name: "+ Add" }).click();
  await expect(page.getByText(NOTE)).toBeVisible();

  await page.locator('textarea[name="body"]').fill("Still writing");
  await save(page);
  expect((await storedPost(post.id)).body).toBe("Still writing");
  expect(await storedLocations(post.id)).toHaveLength(0);
  // Left out of the save, not off the screen.
  await expect(page.getByPlaceholder("Location name")).toHaveCount(1);
  await expect(page.getByText(NOTE)).toBeVisible();

  await page.locator('textarea[name="body"]').fill("Typed before publishing");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByText("Name or remove the unnamed location first.")).toBeVisible();
  const refused = await storedPost(post.id);
  expect(refused.publishedAt).toBeNull();
  expect(refused.body).toBe("Still writing");
});

test("clearing a saved location's name keeps it as it was", async ({ page }) => {
  await resetDb();
  const post = await createTestPost({ title: "Somewhere", published: false });
  await testDb.insert(postLocations).values({
    postId: post.id,
    latitude: 32.7,
    longitude: 130.3,
    locationLabel: "Shimabara",
    position: 0,
  });
  await signInAs(page, "author", `/admin/posts/${post.id}/edit`);

  await page.getByPlaceholder("Location name").fill("");
  await expect(page.getByText(NOTE)).toBeVisible();
  await page.locator('textarea[name="body"]').fill("Still writing");
  await save(page);

  expect((await storedPost(post.id)).body).toBe("Still writing");
  expect(await storedLocations(post.id)).toMatchObject([
    { latitude: 32.7, longitude: 130.3, locationLabel: "Shimabara", position: 0 },
  ]);
  await expect(page.getByPlaceholder("Location name")).toHaveValue("");
});
