import { test, expect, request } from "@playwright/test";
import { createTestPosts, resetDb } from "./db-helpers";
import { signInAs } from "./login-helper";

// specs/020-load-as-you-scroll: loading more posts is a Server Action, and
// every Server Action is a public endpoint. This takes the real request a
// logged-in reader's loading of more posts sends and replays it with no
// session, to the gated home page and to /login, which proxy.ts leaves open.
// Neither may return a post. (Next forwards an action posted to a page that
// doesn't use it to one that does, so both paths meet proxy.ts before the
// action's own getSession() check; tests/unit/timeline-action.test.ts
// covers that check directly.)
test.describe("020: the load-more action needs a session", () => {
  test("an unauthenticated replay returns no posts", async ({ page, baseURL }) => {
    await resetDb();
    // More than one batch, so there is a second batch to ask for. The
    // oldest is created first, so it is last in the newest-first list.
    const [oldest] = await createTestPosts([
      "Load-more oldest post",
      ...Array.from({ length: 21 }, (_, i) => `Load-more filler ${i}`),
    ]);

    await signInAs(page, "reader", "/?sort=old");
    // At this size the first batch fills the screen, so nothing loads by
    // itself until the reader scrolls down.
    await page.setViewportSize({ width: 390, height: 664 });
    await page.goto("/?sort=old");
    const actionRequest = page.waitForRequest(
      (req) => req.method() === "POST" && Boolean(req.headers()["next-action"]),
    );
    // Scrolling to the link is enough to send it. Clicking would race that:
    // the list starts loading and removes the link before the click lands.
    await page.getByRole("button", { name: "Load more posts" }).scrollIntoViewIfNeeded();
    const captured = await actionRequest;
    // Oldest first, the second batch holds the newest posts, not `oldest`.
    await expect(page.getByText("Load-more filler 20")).toBeVisible();

    // The headers that make it a Server Action call, without the cookie
    // (and without the dev server's per-tab request ids).
    const headers = {
      accept: captured.headers()["accept"],
      "content-type": captured.headers()["content-type"],
      "next-action": captured.headers()["next-action"],
      "next-router-state-tree": captured.headers()["next-router-state-tree"],
    };
    const body = captured.postData() ?? "";
    // Ask for the first batch, which certainly has posts, including `oldest`.
    const firstBatchBody = body.replace(/"offset":\d+/, '"offset":0');

    // Control: the same call with the reader's session does return posts.
    const authed = await page.request.post("/", { headers, data: firstBatchBody });
    expect(authed.status()).toBe(200);
    expect(await authed.text()).toContain(oldest.id);

    const anonymous = await request.newContext({ baseURL });
    try {
      const home = await anonymous.post("/", { headers, data: firstBatchBody, maxRedirects: 0 });
      expect(home.status()).toBe(307);
      expect(home.headers()["location"]).toMatch(/^\/login/);
      expect(await home.text()).not.toContain(oldest.id);

      const viaLogin = await anonymous.post("/login", {
        headers,
        data: firstBatchBody,
        maxRedirects: 0,
      });
      const text = await viaLogin.text();
      expect(text).not.toContain(oldest.id);
      expect(text).not.toContain("Load-more");
    } finally {
      await anonymous.dispose();
    }
  });
});
