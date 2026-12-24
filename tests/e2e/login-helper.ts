import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";
import { GROUP } from "./fixtures";

// Fills in and submits the login form already on screen.
export async function enterPassword(page: Page, password: string) {
  const field = page.locator('input[name="password"]');
  // The form focuses it once React is running; a submit before then can be
  // lost on a dev server that's busy compiling.
  await expect(field).toBeFocused();
  await field.fill(password);
  await page.click('button[type="submit"]');
}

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
  await enterPassword(page, password);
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
  return join(__dirname, ".auth", GROUP, `${role}.json`);
}

export async function signInAs(page: Page, role: SavedRole, path = "/") {
  const { cookies } = JSON.parse(readFileSync(authFile(role), "utf8"));
  await page.context().addCookies(cookies);
  await page.goto(path);
  if (path.endsWith("/edit")) await editorReady(page);
}

// Waits until React is running the post editor. Before then a click on Save
// does nothing, and the editor already reads "All changes saved".
export async function editorReady(page: Page) {
  await page.waitForFunction(() => {
    const body = document.querySelector('textarea[name="body"]');
    return body !== null && Object.keys(body).some((key) => key.startsWith("__reactProps"));
  });
}
