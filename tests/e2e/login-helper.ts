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
