import { test, expect } from "@playwright/test";
import { createTestPost, resetDb, testDb } from "./db-helpers";
import { photos, posts } from "../../lib/db/schema";
import { eq } from "drizzle-orm";
import { authFile, loginAs } from "./login-helper";
import { AUTHOR_PASSWORD, READER_PASSWORD, SCHEDULED_PUBLISH_SECRET } from "./fixtures";

test.describe("T045: unauthenticated access redirects to /login", () => {
  test("/, a post, and /admin* all redirect", async ({ page }) => {
    await resetDb();
    const post = await createTestPost({ title: "T045 post", published: true });

    for (const path of ["/", `/posts/${post.id}`, "/admin", "/admin/new"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/login\?next=/);
    }
  });
});

test.describe("T046: wrong password is rejected", () => {
  test("shows an error and does not grant access", async ({ page }) => {
    await loginAs(page, "definitely-not-the-right-password", undefined, {
      expectSuccess: false,
    });
    await expect(page.getByText("That password didn't work. Double check it!")).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });
});

test.describe("T047: reader password grants reader access only", () => {
  test("reads the timeline but /admin* stays blocked", async ({ page }) => {
    await loginAs(page, READER_PASSWORD, "/");
    await expect(page).toHaveURL("/");

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login\?next=%2Fadmin/);
  });
});

test.describe("T048: author password grants full access", () => {
  test("reaches both reader and admin routes", async ({ page }) => {
    await loginAs(page, AUTHOR_PASSWORD, "/");
    await expect(page).toHaveURL("/");

    await page.goto("/admin");
    await expect(page).toHaveURL("/admin");
    // The Posts/Galleries switch is the admin list's title.
    await expect(page.getByRole("group", { name: "Content type" })).toBeVisible();
  });
});

test.describe("013-scheduled-posts: the publish route is gated by its secret", () => {
  test("no secret and a wrong secret both 401 and publish nothing", async ({ request }) => {
    await resetDb();
    const post = await createTestPost({
      title: "Due but unreachable",
      published: false,
      scheduledAt: new Date(Date.now() - 60_000),
    });

    const none = await request.post("/api/cron/publish-scheduled");
    expect(none.status()).toBe(401);

    const wrong = await request.post("/api/cron/publish-scheduled", {
      headers: { authorization: "Bearer not-the-secret" },
    });
    expect(wrong.status()).toBe(401);

    const [row] = await testDb.select().from(posts).where(eq(posts.id, post.id));
    expect(row.publishedAt).toBeNull();
    expect(row.scheduledAt).not.toBeNull();

    // And the right secret does publish it, so the 401s above mean the gate
    // and not a broken route.
    const ok = await request.post("/api/cron/publish-scheduled", {
      headers: { authorization: `Bearer ${SCHEDULED_PUBLISH_SECRET}` },
    });
    expect(ok.status()).toBe(200);
  });
});

test.describe("016-external-images: the image proxy is behind the password gate", () => {
  test("refuses an unauthenticated request, and is reachable once logged in", async ({
    page,
    request,
  }) => {
    await resetDb();
    // Never actually fetched: the unauthenticated request must be stopped
    // before the route looks anything up.
    const [photo] = await testDb
      .insert(photos)
      .values({ sourceUrl: "https://example.com/e2e-external.jpg" })
      .returning();

    const anon = await request.get(`/api/external-image/${photo.id}`, { maxRedirects: 0 });
    expect(anon.status()).not.toBe(200);
    expect(anon.headers()["content-type"] ?? "").not.toMatch(/^image\//);

    // Logged in, the route itself answers (a 404 for an unknown photo, so
    // this needs no outside network) — the refusal above was the gate.
    await loginAs(page, READER_PASSWORD, "/");
    const unknown = await page.request.get(
      "/api/external-image/00000000-0000-4000-8000-000000000000",
    );
    expect(unknown.status()).toBe(404);
  });
});

test.describe("photo upload permission: only the author gets it", () => {
  // What upload() in the browser sends first, asking for a token.
  const tokenRequest = {
    type: "blob.generate-client-token",
    payload: {
      pathname: "AbCd2345/00000000-0000-4000-8000-000000000000.jpg",
      callbackUrl: "http://localhost/api/photos/upload",
      clientPayload: null,
      multipart: false,
    },
  };

  for (const role of [null, "reader"] as const) {
    test(`${role ?? "a signed-out visitor"} is refused`, async ({ playwright, baseURL }) => {
      const context = await playwright.request.newContext({
        baseURL,
        storageState: role ? authFile(role) : undefined,
      });
      const response = await context.post("/api/photos/upload", { data: tokenRequest });
      expect(response.status()).toBe(400);
      expect(await response.json()).not.toHaveProperty("clientToken");
      await context.dispose();
    });
  }

  test("the author gets a token", async ({ playwright, baseURL }) => {
    const context = await playwright.request.newContext({
      baseURL,
      storageState: authFile("author"),
    });
    const response = await context.post("/api/photos/upload", { data: tokenRequest });
    expect(response.status()).toBe(200);
    expect((await response.json()).clientToken).toMatch(/^vercel_blob_client_/);
    await context.dispose();
  });
});
