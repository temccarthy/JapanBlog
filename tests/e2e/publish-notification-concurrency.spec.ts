import { test, expect, chromium } from "@playwright/test";
import { createTestPost, createTestSubscription, resetDb, testDb } from "./db-helpers";
import { loginAs } from "./login-helper";
import { AUTHOR_PASSWORD, SCHEDULED_PUBLISH_SECRET } from "./fixtures";
import { posts } from "../../lib/db/schema";
import { eq } from "drizzle-orm";

// Unlike 002-replies' comment-rate-limit-concurrency.spec.ts (a regression
// test for a genuine race in a subquery-COUNT pattern), the claim this
// covers — UPDATE posts SET notified_at = now() WHERE ... AND notified_at
// IS NULL RETURNING ... — is a single-row conditional UPDATE, which
// Postgres already serializes via ordinary row-level locking even under
// plain READ COMMITTED; there's no subquery race to discover here the way
// there was for comments. This is regression/robustness coverage for that
// claim holding under concurrent Publish clicks, not the pursuit of a
// known bug.
test("concurrent Publish clicks on the same draft: one publishes, none crash, notifiedAt set", async () => {
  test.setTimeout(60_000);
  await resetDb();
  const post = await createTestPost({ title: "Concurrency notify test", published: false });
  // A confirmed immediate subscriber so notifyPostPublished actually runs
  // its full gather-and-send path (and hits — and gracefully swallows —
  // the expected send failure, since the test webServer has no real
  // Resend credentials per playwright.config.ts), not just an early
  // return on zero recipients.
  await createTestSubscription({ frequency: "immediate" });

  const browser = await chromium.launch();
  const context = await browser.newContext();
  const tabCount = 5;
  const pages = await Promise.all(
    Array.from({ length: tabCount }, () => context.newPage()),
  );

  await Promise.all(
    pages.map((page) => loginAs(page, AUTHOR_PASSWORD, `/admin/posts/${post.id}/edit`)),
  );
  await Promise.all(pages.map((page) => page.waitForLoadState("networkidle")));

  await Promise.all(
    pages.map((page) =>
      page.locator('button[name="intent"][value="publish"]').click(),
    ),
  );
  // Every tab loaded the same revision, so the revision gate lets exactly
  // one publish through and refuses the rest as stale
  // (015-edit-conflicts/plan.md §2). Either way, no tab may crash: a crash
  // in claimNotificationAndSend (e.g. an unhandled send failure) would
  // have broken the winner's publish/redirect itself.
  const outcomes = await Promise.all(
    pages.map(async (page) => {
      const conflict = page
        .getByRole("alert")
        .filter({ hasText: "changed on another device" });
      await expect
        .poll(
          async () =>
            new URL(page.url()).pathname === `/posts/${post.id}` ||
            (await conflict.isVisible()),
          { timeout: 15_000 },
        )
        .toBe(true);
      return new URL(page.url()).pathname === `/posts/${post.id}` ? "published" : "refused";
    }),
  );
  expect(outcomes.filter((o) => o === "published")).toHaveLength(1);
  const winner = pages[outcomes.indexOf("published")];
  await expect(winner.getByRole("heading", { name: "Concurrency notify test" })).toBeVisible();

  const [updated] = await testDb.select().from(posts).where(eq(posts.id, post.id));
  expect(updated.publishedAt).not.toBeNull();
  expect(updated.notifiedAt).not.toBeNull();

  await browser.close();
});

test.describe("013-scheduled-posts: the publish route under concurrency", () => {
  const headers = { authorization: `Bearer ${SCHEDULED_PUBLISH_SECRET}` };

  test("two concurrent calls publish a due item once, with one claim", async ({ request }) => {
    await resetDb();
    const scheduledAt = new Date(Date.now() - 60_000);
    const post = await createTestPost({
      title: "Due once",
      published: false,
      scheduledAt,
    });
    await createTestSubscription({ frequency: "immediate" });

    const responses = await Promise.all([
      request.post("/api/cron/publish-scheduled", { headers }),
      request.post("/api/cron/publish-scheduled", { headers }),
    ]);
    for (const response of responses) expect(response.status()).toBe(200);
    const counts = await Promise.all(
      responses.map(async (r) => (await r.json()).published as number),
    );
    expect(counts.reduce((a, b) => a + b, 0)).toBe(1);

    const [row] = await testDb.select().from(posts).where(eq(posts.id, post.id));
    expect(row.publishedAt?.getTime()).toBe(scheduledAt.getTime());
    expect(row.scheduledAt).toBeNull();
    expect(row.notifiedAt).not.toBeNull();
  });

  test("a draft scheduled for the future isn't published by a call", async ({ request }) => {
    await resetDb();
    const post = await createTestPost({
      title: "Not yet due",
      published: false,
      scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
    });

    const response = await request.post("/api/cron/publish-scheduled", { headers });
    expect((await response.json()).published).toBe(0);

    const [row] = await testDb.select().from(posts).where(eq(posts.id, post.id));
    expect(row.publishedAt).toBeNull();
    expect(row.scheduledAt).not.toBeNull();
  });
});
