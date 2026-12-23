import { test, expect, type BrowserContext } from "@playwright/test";
import { sealData } from "iron-session";
import { loginAs } from "./login-helper";
import {
  AUTHOR_PASSWORD,
  BASE_URL,
  READER_PASSWORD,
  SESSION_SECRET,
} from "./fixtures";

// specs/023-stay-signed-in.
const COOKIE = "japan_blog_session";
const THIRTY_DAYS_S = 30 * 24 * 60 * 60;

async function sessionCookie(context: BrowserContext) {
  const cookies = await context.cookies();
  return cookies.find((c) => c.name === COOKIE);
}

// A cookie exactly as lib/session.ts would seal it, for sign-ins this
// browser didn't make itself (a pre-release one, or one from before a
// password change).
// `ttl: 0` seals with no expiry, as every pre-release cookie was.
async function plantSession(
  context: BrowserContext,
  data: object,
  { ttl = THIRTY_DAYS_S } = {},
) {
  const value = await sealData(data, { password: SESSION_SECRET, ttl });
  await context.addCookies([
    { name: COOKIE, value, url: BASE_URL, httpOnly: true, sameSite: "Lax" },
  ]);
}

function expectExpiresInAboutThirtyDays(expires: number | undefined) {
  const nowS = Date.now() / 1000;
  expect(expires).toBeGreaterThan(nowS + THIRTY_DAYS_S - 5 * 60);
  expect(expires).toBeLessThanOrEqual(nowS + THIRTY_DAYS_S + 60);
}

for (const [role, password] of [
  ["reader", READER_PASSWORD],
  ["author", AUTHOR_PASSWORD],
] as const) {
  test(`signing in as ${role} lasts 30 days, not just the browser session`, async ({
    page,
    context,
  }) => {
    await loginAs(page, password, "/");
    const cookie = await sessionCookie(context);
    expect(cookie?.expires).not.toBe(-1);
    expectExpiresInAboutThirtyDays(cookie?.expires);
  });
}

test("a sign-in from before a password change is rejected and cleared", async ({
  page,
  context,
}) => {
  await plantSession(context, {
    role: "reader",
    pw: "fingerprint-of-an-old-password",
    renewedAt: Date.now(),
  });

  await page.goto("/");
  await expect(page).toHaveURL(/\/login\?next=%2F/);
  expect(await sessionCookie(context)).toBeUndefined();
});

test("a sign-in from before this shipped is upgraded, not signed out", async ({
  page,
  context,
}) => {
  await plantSession(context, { role: "reader" }, { ttl: 0 });
  const before = (await sessionCookie(context))?.value;

  await page.goto("/");
  await expect(page).toHaveURL("/");
  const after = await sessionCookie(context);
  expect(after?.value).not.toBe(before);
  expectExpiresInAboutThirtyDays(after?.expires);

  // The upgraded cookie keeps working on the next visit.
  await page.goto("/about");
  await expect(page).toHaveURL("/about");
});
