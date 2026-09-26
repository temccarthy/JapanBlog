import { test, expect } from "@playwright/test";
import { loginAs } from "./login-helper";
import { READER_PASSWORD } from "./fixtures";

test.describe("Unexpected errors show the maintenance page", () => {
  test("a page that throws renders the friendly message, not a crash", async ({
    page,
  }) => {
    await loginAs(page, READER_PASSWORD, "/");
    await expect(page).toHaveURL("/");

    await page.goto("/e2e-throw");

    await expect(
      page.getByRole("heading", { name: /maintenance going on/i }),
    ).toBeVisible();
    await expect(page.getByText("come back a little later")).toBeVisible();
    // Rendered inside the root layout (app/error.tsx), which keeps the
    // site title, not the bare global-error.tsx fallback, which sets its own.
    await expect(page).toHaveTitle("Tim goes to Japan");
    // Nothing from the thrown error leaks to the reader.
    await expect(page.getByText("deliberate render failure")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  });
});
