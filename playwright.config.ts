import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import {
  AUTHOR_PASSWORD_HASH,
  BASE_URL,
  PORT,
  READER_PASSWORD_HASH,
  SCHEDULED_PUBLISH_SECRET,
  SESSION_SECRET,
} from "./tests/e2e/fixtures";

// .env.e2e holds only E2E_DATABASE_URL — kept separate from .env.local
// (which has the real DATABASE_URL plus whatever else lives there) so
// anything that only needs the throwaway branch, like this config and
// scripts/run-e2e-dev.sh, never has to touch the file with real secrets.
if (existsSync(".env.e2e")) process.loadEnvFile(".env.e2e");

const E2E_DATABASE_URL = process.env.E2E_DATABASE_URL;
if (!E2E_DATABASE_URL) {
  throw new Error(
    "E2E_DATABASE_URL is not set in .env.e2e — needs a throwaway Neon " +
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
      // Compiles the always-throwing app/(authenticated)/e2e-throw page
      // (page.e2e.tsx, see next.config.ts pageExtensions) used by
      // error-page.spec.ts.
      E2E_ENABLE_THROW_PAGE: "1",
      DATABASE_URL: E2E_DATABASE_URL,
      // Own distDir (see next.config.ts) so this can run even if a plain
      // `npm run dev` is already up on port 3000 — Next's one-dev-server-
      // per-directory lock is keyed off distDir, not port.
      NEXT_DIST_DIR: ".next-e2e-test",
      READER_PASSWORD_HASH,
      AUTHOR_PASSWORD_HASH,
      SESSION_SECRET,
      SCHEDULED_PUBLISH_SECRET,
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
