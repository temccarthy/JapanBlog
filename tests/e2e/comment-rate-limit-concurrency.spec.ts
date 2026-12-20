import { test, expect, chromium } from "@playwright/test";
import { createTestPost, resetDb, testDb } from "./db-helpers";
import { signInAs } from "./login-helper";
import { comments } from "../../lib/db/schema";
import { eq } from "drizzle-orm";
import { COMMENT_RATE_LIMIT_MAX_ATTEMPTS } from "../../lib/comment-rate-limit";

// Regression test for the race a code review caught: the original
// check-then-insert rate limit ran the count check and the insert as two
// separate round trips, so concurrent requests from the same IP could all
// read the same pre-insert count and all pass, blowing past the threshold
// in one burst. lib/actions/comments.ts now gates the INSERT itself on a
// subquery COUNT in one statement — this fires a real burst of concurrent
// submissions (same browser, same IP, separate tabs so each has its own
// independent form state) and asserts the total accepted comments never
// exceeds the threshold, which the old code could fail under load even
// though every *sequential* test (comment-rate-limit.spec.ts) passed.
test("a concurrent burst from one IP never exceeds the threshold", async () => {
  test.setTimeout(180_000);
  await resetDb();
  const post = await createTestPost({ title: "Concurrency rate limit test" });

  const browser = await chromium.launch();
  const context = await browser.newContext();
  const burstSize = COMMENT_RATE_LIMIT_MAX_ATTEMPTS + 5;
  const pages = await Promise.all(
    Array.from({ length: burstSize }, () => context.newPage()),
  );

  await Promise.all(
    pages.map((page) => signInAs(page, "reader", `/posts/${post.id}`)),
  );
  await Promise.all(pages.map((page) => page.waitForLoadState("networkidle")));

  // Fire every submission at once — same IP (one browser context), no
  // waiting between them, which is exactly the interleaving the old
  // select-then-insert code couldn't survive.
  await Promise.all(
    pages.map(async (page, i) => {
      const commentForm = page
        .locator("form")
        .filter({ has: page.getByRole("button", { name: "Post reply" }) });
      await commentForm.getByLabel("Your name").fill("Burst");
      await commentForm.getByLabel("Write a reply").fill(`Concurrent ${i}`);
      await commentForm.getByRole("button", { name: "Post reply" }).click();
    }),
  );
  // Each submission ends in one of two visible outcomes: its reply appears,
  // or the "too quickly" error does. Waiting for that replaces a fixed sleep.
  await Promise.all(
    pages.map((page, i) =>
      expect(
        page
          .getByText(`Concurrent ${i}`, { exact: true })
          .or(page.getByRole("alert").filter({ hasText: "too quickly" })),
      ).toBeVisible(),
    ),
  );

  const inserted = await testDb
    .select()
    .from(comments)
    .where(eq(comments.postId, post.id));

  expect(inserted.length).toBeLessThanOrEqual(COMMENT_RATE_LIMIT_MAX_ATTEMPTS);

  await browser.close();
});
