import { chromium } from "@playwright/test";
import { resetDb } from "./db-helpers";
import { AUTHOR_PASSWORD, BASE_URL, READER_PASSWORD } from "./fixtures";
import { authFile, loginAs, type SavedRole } from "./login-helper";

// Logs in once per role through the real /login form and saves the session
// cookie for signInAs() (login-helper.ts). Runs after the webServer is up.
async function saveSession(
  browser: Awaited<ReturnType<typeof chromium.launch>>,
  role: SavedRole,
  password: string,
) {
  const context = await browser.newContext({ baseURL: BASE_URL });
  const page = await context.newPage();
  await loginAs(page, password, "/");
  await context.storageState({ path: authFile(role) });
  await context.close();
}

export default async function globalSetup() {
  await resetDb();
  const browser = await chromium.launch();
  try {
    await saveSession(browser, "reader", READER_PASSWORD);
    await saveSession(browser, "author", AUTHOR_PASSWORD);
  } finally {
    await browser.close();
  }
}
