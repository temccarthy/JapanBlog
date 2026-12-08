import { test, expect } from "@playwright/test";
import { createTestPost, resetDb } from "./db-helpers";
import { loginAs } from "./login-helper";
import { READER_PASSWORD } from "./fixtures";
import { COMMENT_RATE_LIMIT_MAX_ATTEMPTS } from "../../lib/comment-rate-limit";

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

    await loginAs(page, READER_PASSWORD, `/posts/${post.id}`);

    const commentForm = page
      .locator("form")
      .filter({ has: page.getByRole("button", { name: "Post reply" }) });

    for (let i = 0; i < COMMENT_RATE_LIMIT_MAX_ATTEMPTS; i++) {
      await commentForm.getByLabel("Your name").fill("Reader");
      await commentForm.getByLabel("Write a reply").fill(`Attempt ${i}`);
      await commentForm.getByRole("button", { name: "Post reply" }).click();
      await expect(page.getByText(`Attempt ${i}`, { exact: true })).toBeVisible();
    }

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
