import { test, expect, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { createTestPhoto, createTestPost, resetDb, testDb } from "./db-helpers";
import { signInAs } from "./login-helper";
import { posts } from "../../lib/db/schema";

// 017-architecture-deepening Part C: the server renumbers the stored body's
// photo links in the same step that removes or reorders media.

const BODY = "See [first](photo:1) and [second](photo:2).";

function body(page: Page) {
  return page.locator('textarea[name="body"]');
}

async function stored(id: string) {
  const [row] = await testDb
    .select({ body: posts.body, revision: posts.revision })
    .from(posts)
    .where(eq(posts.id, id));
  return row;
}

async function setup() {
  await resetDb();
  const post = await createTestPost({ title: "Remap", body: BODY, published: false });
  await createTestPhoto({ postId: post.id, position: 0 });
  await createTestPhoto({ postId: post.id, position: 1 });
  return post;
}

async function removeFirstPhoto(page: Page) {
  page.once("dialog", (dialog) => dialog.accept());
  // Scoped to the sortable tile grid, as in media-attach.spec.ts.
  await page
    .locator('[aria-roledescription="sortable"]')
    .getByRole("button", { name: "Delete photo" })
    .first()
    .click();
}

function conflictBanner(page: Page) {
  return page.getByRole("alert").filter({ hasText: "changed on another device" });
}

test.describe("017 media body remap", () => {
  test("removing a linked photo remaps the stored body, and the same tab can save after", async ({
    page,
  }) => {
    const post = await setup();
    await signInAs(page, "author", `/admin/posts/${post.id}/edit`);

    await removeFirstPhoto(page);
    await expect
      .poll(async () => stored(post.id))
      .toEqual({ body: "See first and [second](photo:1).", revision: 1 });

    // The tab adopted the new revision: its own save must not conflict. Wait
    // for it: the database has the change before the page hears back, and
    // what's typed in between is replaced.
    await expect(body(page)).toHaveValue("See first and [second](photo:1).");
    await body(page).fill("See first and [second](photo:1). More.");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("All changes saved")).toBeVisible();
    await expect(conflictBanner(page)).toHaveCount(0);
    expect((await stored(post.id)).body).toBe("See first and [second](photo:1). More.");
  });

  test("a clean second tab picks up the remapped body", async ({ browser }) => {
    const post = await setup();
    const context = await browser.newContext();
    const a = await context.newPage();
    await signInAs(a, "author", `/admin/posts/${post.id}/edit`);
    const b = await context.newPage();
    await b.goto(`/admin/posts/${post.id}/edit`);

    await removeFirstPhoto(a);
    await expect.poll(async () => (await stored(post.id)).revision).toBe(1);

    // Re-fire until it lands: under load tab B may not have hydrated its
    // listener yet when the first event goes out.
    await expect(async () => {
      await b.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await expect(body(b)).toHaveValue("See first and [second](photo:1).", {
        timeout: 1000,
      });
    }).toPass({ timeout: 15000 });
    await expect(b.getByText("Updated with changes from another device.")).toBeVisible();
    await context.close();
  });

  test("a remove from a conflicted tab still remaps the stored body", async ({ browser }) => {
    const post = await setup();
    const context = await browser.newContext();
    const a = await context.newPage();
    await signInAs(a, "author", `/admin/posts/${post.id}/edit`);
    const b = await context.newPage();
    await b.goto(`/admin/posts/${post.id}/edit`);

    // B saves its own version, keeping both links.
    // Let the page hydrate first: a fill before it can be merged with the
    // server-rendered text instead of replacing it.
    await b.waitForLoadState("networkidle");
    await body(b).fill("B says [one](photo:1) and [two](photo:2).");
    await expect(body(b)).toHaveValue("B says [one](photo:1) and [two](photo:2).");
    await b.getByRole("button", { name: "Save", exact: true }).click();
    await expect(b.getByText("All changes saved")).toBeVisible();

    // A's save is refused, so A is conflicted.
    await body(a).fill("A says hello");
    await a.getByRole("button", { name: "Save", exact: true }).click();
    await expect(conflictBanner(a)).toBeVisible();

    // A removes photo 1; the stored body (B's text) is remapped regardless.
    await removeFirstPhoto(a);
    await expect
      .poll(async () => (await stored(post.id)).body)
      .toBe("B says one and [two](photo:1).");
    await context.close();
  });
});
