// The scratch server (npm run dev:scratch): `next dev` on port 3100 with a
// throwaway, empty local database and the committed fixture passwords
// (tests/e2e/fixtures.ts). For Claude to try out changes that save, delete or
// send; the database is deleted when the server stops.
//
//   npm run dev:scratch                    empty
//   npm run dev:scratch -- --mock          with the mock posts (seed-e2e-mock.ts)
//   npm run dev:scratch -- --mock --many   and enough of them to scroll
//
// NODE_ENV=test means Next never reads .env.local, so no real credentials are
// in play. NEXT_DIST_DIR gives this server its own build folder: Next's
// one-dev-server-per-directory lock is keyed off that, not the port, so it can
// run alongside `npm run dev`.
import { spawn } from "node:child_process";
import {
  AUTHOR_PASSWORD_HASH,
  READER_PASSWORD_HASH,
  SCHEDULED_PUBLISH_SECRET,
  SESSION_SECRET,
} from "../tests/e2e/fixtures.ts";
import { startPostgres } from "./test-db/postgres.mts";

const args = process.argv.slice(2);
const postgres = await startPostgres();
const url = await postgres.createDatabase("scratch");

if (args.includes("--mock")) {
  // Not spawnSync: that would block the adapter, which runs in this process.
  const seed = spawn(
    "npx",
    ["tsx", "scripts/seed-e2e-mock.ts", ...args.filter((arg) => arg === "--many")],
    { stdio: "inherit", env: { ...process.env, ...postgres.childEnv, E2E_DATABASE_URL: url } },
  );
  const seeded = await new Promise((resolve) => seed.on("close", resolve));
  if (seeded !== 0) process.exit(1);
}

const server = spawn("node_modules/.bin/next", ["dev", "-p", "3100"], {
  stdio: "inherit",
  env: {
    ...process.env,
    ...postgres.childEnv,
    NODE_ENV: "test",
    DATABASE_URL: url,
    NEXT_DIST_DIR: ".next-e2e",
    E2E_ENABLE_THROW_PAGE: "1",
    READER_PASSWORD_HASH,
    AUTHOR_PASSWORD_HASH,
    SESSION_SECRET,
    SCHEDULED_PUBLISH_SECRET,
  },
});
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.on(signal, () => server.kill(signal));
}
server.on("close", async (code) => {
  await postgres.stop();
  process.exit(code ?? 0);
});
