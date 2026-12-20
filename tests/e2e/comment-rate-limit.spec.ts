import { test, expect } from "@playwright/test";
import { createTestPost, resetDb, testDb } from "./db-helpers";
import { signInAs } from "./login-helper";
import { COMMENT_RATE_LIMIT_MAX_ATTEMPTS } from "../../lib/comment-rate-limit";
import { commentAttempts } from "../../lib/db/schema";

// Covers the IP-based limiter in lib/actions/comments.ts (002-replies
// plan.md §5a) — same "not unit-testable, needs a real request context"
// reasoning as comment-soft-delete.spec.ts. Every request in this test
// comes from the same Playwright-driven browser, so it shares one IP and
// exercises the real per-IP counting.
test.describe("comment rate limiting", () => {
  test("blocks after the threshold and reports a clear error", async ({
    page,
  }) => {
    await resetDb();
    const post = await createTestPost({ title: "Rate limit test post" });

    await signInAs(page, "reader", `/posts/${post.id}`);

    const commentForm = page
      .locator("form")
      .filter({ has: page.getByRole("button", { name: "Post reply" }) });

    // One real submission, so the server records the IP it derives for this
    // browser. The remaining attempts up to the threshold are seeded for
    // that same IP rather than clicked through the form one by one (each
    // click costs a server action round-trip). Sequential posting is still
    // exercised by the first submission; the burst test covers the race.
    await commentForm.getByLabel("Your name").fill("Reader");
    await commentForm.getByLabel("Write a reply").fill("Attempt 0");
    await commentForm.getByRole("button", { name: "Post reply" }).click();
    await expect(page.getByText("Attempt 0", { exact: true })).toBeVisible();

    const [first] = await testDb.select().from(commentAttempts);
    await testDb
      .insert(commentAttempts)
      .values(
        Array.from({ length: COMMENT_RATE_LIMIT_MAX_ATTEMPTS - 1 }, () => ({
          ip: first.ip,
        })),
      );

    // One more than the threshold — should be rejected, not posted.
    await commentForm.getByLabel("Your name").fill("Reader");
    await commentForm.getByLabel("Write a reply").fill("One too many");
    await commentForm.getByRole("button", { name: "Post reply" }).click();

    await expect(commentForm.getByRole("alert")).toHaveText(
      "You're posting comments too quickly — please wait a few minutes and try again.",
    );
    await expect(page.getByText("One too many")).not.toBeVisible();
  });
});
