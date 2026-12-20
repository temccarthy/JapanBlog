import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "@playwright/test";

// Waits for the login to finish (the page leaves /login) so a following
// goto() can't cancel it mid-flight and land back on the login page. Pass
// `{ expectSuccess: false }` for a deliberately rejected password.
export async function loginAs(
  page: Page,
  password: string,
  next?: string,
  { expectSuccess = true }: { expectSuccess?: boolean } = {},
) {
  const url = next ? `/login?next=${encodeURIComponent(next)}` : "/login";
  await page.goto(url);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
  if (expectSuccess) {
    await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  }
}

// ---------------------------------------------------------------------------
// Saved sign-in. global-setup logs in once per role and saves the session
// cookie here; signInAs() drops it into a page's context, so a test that only
// needs "be signed in" skips the /login round-trip (~1s each). Sessions are a
// sealed cookie with no server-side state, so one cookie serves every test.
// Tests of the login flow itself (access-control, redirect-safety) keep
// loginAs().
// ---------------------------------------------------------------------------

export type SavedRole = "reader" | "author";

export function authFile(role: SavedRole) {
  return join(__dirname, ".auth", `${role}.json`);
}

export async function signInAs(page: Page, role: SavedRole, path = "/") {
  const { cookies } = JSON.parse(readFileSync(authFile(role), "utf8"));
  await page.context().addCookies(cookies);
  await page.goto(path);
}
