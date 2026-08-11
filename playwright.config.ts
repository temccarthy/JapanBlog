import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import {
  AUTHOR_PASSWORD_HASH,
  BASE_URL,
  PORT,
  READER_PASSWORD_HASH,
  SESSION_SECRET,
} from "./tests/e2e/fixtures";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL;
if (!E2E_DATABASE_URL) {
  throw new Error(
    "E2E_DATABASE_URL is not set in .env.local — needs a throwaway Neon " +
      "branch's connection string, kept separate from the real DATABASE_URL.",
  );
}

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  // Tests share one DB and one server — serial avoids cross-test races
  // (e.g. one test's leftover post affecting another's timeline check).
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: BASE_URL,
  },
  webServer: {
    command: `npm run dev -- -p ${PORT}`,
    url: `${BASE_URL}/login`,
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      // Spread explicitly rather than relying on Playwright's default
      // env-merging behavior — guarantees PATH/node resolution survive
      // regardless of that behavior.
      ...process.env,
      // NODE_ENV=test makes Next's env loader skip .env.local (the real
      // production secrets) entirely, so these are the only values in
      // play for this server instance.
      NODE_ENV: "test",
      DATABASE_URL: E2E_DATABASE_URL,
      READER_PASSWORD_HASH,
      AUTHOR_PASSWORD_HASH,
      SESSION_SECRET,
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
