// Applies the SQL in ./drizzle to a database. Usage (via package.json):
//   npm run db:migrate        # real database (DATABASE_URL_UNPOOLED, .env.local)
//   npm run db:migrate:e2e    # throwaway E2E branch (E2E_DATABASE_URL, .env.e2e)
//
// Why not `drizzle-kit migrate`: with only @neondatabase/serverless
// installed it picks the websocket driver, prints a warning, and exits 1
// with no error message. This uses the same neon-http driver as the app
// (lib/db/index.ts), which works and reports failures.
//
// Local test databases are migrated by the test launchers themselves.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

const MIGRATIONS = fileURLToPath(new URL("../drizzle", import.meta.url));

// Also used to prepare the tests' local database (test-db/postgres.mts).
export async function migrateDatabase(url: string) {
  await migrate(drizzle(neon(url)), { migrationsFolder: MIGRATIONS });
}

async function main() {
  const e2e = process.argv.includes("--e2e");
  const envFile = e2e ? ".env.e2e" : ".env.local";
  const envVar = e2e ? "E2E_DATABASE_URL" : "DATABASE_URL_UNPOOLED";

  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const url = process.env[envVar];
  if (!url) {
    console.error(`${envVar} is not set (looked in ${envFile}).`);
    process.exit(1);
  }

  const host = new URL(url).host;
  console.log(`Migrating ${e2e ? "E2E" : "PRODUCTION"} database (${host})...`);

  try {
    await migrateDatabase(url);
    console.log("Done.");
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
