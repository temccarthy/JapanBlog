import type { Page } from "@playwright/test";

export async function loginAs(page: Page, password: string, next?: string) {
  const url = next ? `/login?next=${encodeURIComponent(next)}` : "/login";
  await page.goto(url);
  await page.fill('input[name="password"]', password);
  await page.click('button[type="submit"]');
}
