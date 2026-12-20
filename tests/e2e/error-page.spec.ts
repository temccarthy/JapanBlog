import { test, expect } from "@playwright/test";
import { loginAs } from "./login-helper";
import { READER_PASSWORD } from "./fixtures";

// Runs against `next dev`, so it proves the boundary renders and keeps the
// shell, not production status codes or error-message redaction.
test.describe("Unexpected errors show a friendly error page", () => {
  test("a page that throws keeps the nav and offers a way home", async ({
    page,
  }) => {
    await loginAs(page, READER_PASSWORD, "/");
    await expect(page).toHaveURL("/");

    await page.goto("/e2e-throw");

    await expect(
      page.getByRole("heading", { name: /something went wrong/i }),
    ).toBeVisible();
    // Caught by app/(authenticated)/error.tsx, so the site title and the
    // authenticated shell survive; the bare global-error.tsx sets its own.
    await expect(page).toHaveTitle("Tim goes to Japan");
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Pages" })).toBeVisible();
    // Message redaction for Server Component errors is Next's own
    // production-only behavior (see error.md's "Good to know" on
    // error.message), not something this app's code controls, and dev
    // always includes the message (plus its own error overlay) for
    // debugging — so it isn't meaningfully checkable against `next dev`
    // and isn't asserted here.
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

    await page.getByRole("link", { name: "Go home" }).click();
    await expect(page).toHaveURL("/");
  });
});
