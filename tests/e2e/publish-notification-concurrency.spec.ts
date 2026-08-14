import { test, expect, chromium } from "@playwright/test";
import { createTestPost, createTestSubscription, resetDb, testDb } from "./db-helpers";
import { loginAs } from "./login-helper";
import { AUTHOR_PASSWORD } from "./fixtures";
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
test("concurrent Publish clicks on the same draft don't crash and notifiedAt ends up set", async () => {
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
  await Promise.all(
    pages.map((page) => page.waitForURL(`/posts/${post.id}`, { timeout: 15_000 })),
  );

  // Every tab landed on the published post with no error page — a crash
  // in claimNotificationAndSend (e.g. an unhandled send failure) would
  // have broken the publish/redirect itself, not just the notification.
  for (const page of pages) {
    await expect(page.getByRole("heading", { name: "Concurrency notify test" })).toBeVisible();
  }

  const [updated] = await testDb.select().from(posts).where(eq(posts.id, post.id));
  expect(updated.publishedAt).not.toBeNull();
  expect(updated.notifiedAt).not.toBeNull();

  await browser.close();
});
