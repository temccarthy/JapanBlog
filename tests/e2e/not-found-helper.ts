import { expect, type Page } from "@playwright/test";

// These routes have a loading.tsx, so the response has already started
// streaming (HTTP 200) by the time notFound() runs and the status can't
// change (see Next's loading.tsx docs, "Status codes"). The not-found page is
// what a reader gets, so that's what we assert.
export async function expectNotFoundPage(page: Page) {
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
}
