import { defineConfig, devices } from "@playwright/test";
import {
  AUTHOR_PASSWORD_HASH,
  BASE_URL,
  GROUP,
  PORT,
  READER_PASSWORD_HASH,
  SCHEDULED_PUBLISH_SECRET,
  SESSION_SECRET,
} from "./tests/e2e/fixtures";
import { testDatabaseUrl } from "./tests/e2e/database-url";

const E2E_DATABASE_URL = testDatabaseUrl();

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  // Within a run, tests share one DB and one server — serial avoids
  // cross-test races (e.g. one test's leftover post affecting another's
  // timeline check). scripts/e2e.mts gets its speed from several runs at once,
  // each with its own server and database.
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  // A dev server compiling a page for the first time, with two others busy
  // beside it, can take more than the default 5 seconds.
  expect: { timeout: 10_000 },
  outputDir: `test-results/${GROUP}`,
  use: {
    baseURL: BASE_URL,
  },
  webServer: {
    command: `npm run dev -- -p ${PORT}`,
    url: `${BASE_URL}/login`,
    reuseExistingServer: false,
    // Longer than usual: a server can spend a while fetching fonts from
    // Google on a slow connection before it answers.
    timeout: 120_000,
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
      NEXT_DIST_DIR: `.next-e2e-test-${GROUP}`,
      READER_PASSWORD_HASH,
      AUTHOR_PASSWORD_HASH,
      SESSION_SECRET,
      SCHEDULED_PUBLISH_SECRET,
      // A made-up token, so upload permission can be checked: a client token
      // is worked out from it locally. Deletes would call Blob's API with it,
      // so that is pointed at nothing.
      BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_e2efixture_not-a-real-token",
      VERCEL_BLOB_API_URL: "http://127.0.0.1:9",
      // Or each refused delete is retried ten times, holding up the page.
      VERCEL_BLOB_RETRIES: "0",
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
