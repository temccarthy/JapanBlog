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
import { spawn, type ChildProcess } from "node:child_process";
import { FIXTURE_ENV } from "../tests/e2e/fixtures.ts";
import { startPostgres } from "./test-db/postgres.mts";

const args = process.argv.slice(2);

// Registered before the database starts, so a Ctrl-C during startup still
// stops and deletes it (by way of process.exit).
const running: { server?: ChildProcess } = {};
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.on(signal, () => {
    if (running.server) running.server.kill(signal);
    else process.exit(130);
  });
}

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

const server = (running.server = spawn("node_modules/.bin/next", ["dev", "-p", "3100"], {
  stdio: "inherit",
  env: {
    ...process.env,
    ...postgres.childEnv,
    NODE_ENV: "test",
    DATABASE_URL: url,
    NEXT_DIST_DIR: ".next-e2e",
    E2E_ENABLE_THROW_PAGE: "1",
    ...FIXTURE_ENV,
  },
}));
server.on("close", async (code) => {
  await postgres.stop();
  process.exit(code ?? 0);
});
