// A throwaway Postgres for one test run, plus the adapter that lets the Neon
// driver reach it. Stopped and deleted when the process exits. A launcher must
// handle signals before calling startPostgres(): a signal that kills Node
// outright skips the cleanup.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { migrateDatabase } from "../migrate.mts";
import { startNeonAdapter } from "./neon-adapter.mts";

// The version Neon runs.
const MAJOR = 17;
const INSTALL = `brew install postgresql@${MAJOR}`;
const REDIRECT = fileURLToPath(new URL("./redirect-neon.cjs", import.meta.url));

function findBinaries(): string {
  let bin = process.env.TEST_PG_BIN;
  let version = "";
  try {
    bin ??= join(
      execFileSync("brew", ["--prefix", `postgresql@${MAJOR}`], { encoding: "utf8" }).trim(),
      "bin",
    );
    version = execFileSync(join(bin, "postgres"), ["--version"], { encoding: "utf8" });
  } catch {
    // Reported below.
  }
  if (!bin || !version.includes(` ${MAJOR}.`)) {
    throw new Error(
      `The tests need Postgres ${MAJOR}. Install it with:\n  ${INSTALL}\n` +
        `or set TEST_PG_BIN to its bin folder.`,
    );
  }
  return bin;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer().on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

const databaseUrl = (name: string) => `postgresql://test:test@db.test.invalid/${name}`;

async function admin(port: number, statement: string) {
  const client = new pg.Client({ host: "127.0.0.1", port, user: "test", database: "postgres" });
  await client.connect();
  try {
    await client.query(statement);
  } finally {
    await client.end();
  }
}

// A migrated database in the Postgres on `port`, copied from the template:
// much faster than migrating each one. Separate from startPostgres so a test
// worker can call it for a server another process started.
export async function createDatabase(port: number, name: string) {
  await admin(port, `CREATE DATABASE "${name}" TEMPLATE template_migrated`);
  return databaseUrl(name);
}

export async function startPostgres() {
  const bin = findBinaries();
  const data = mkdtempSync(join(tmpdir(), "japan-test-pg-"));
  // Without a locale set, Postgres on macOS refuses to start.
  const env = { ...process.env, LC_ALL: "en_US.UTF-8" };
  const pgCtl = (...args: string[]) =>
    execFileSync(join(bin, "pg_ctl"), ["-D", data, "-w", ...args], { env, stdio: "pipe" });

  let stopped = false;
  function stopNow() {
    if (stopped) return;
    stopped = true;
    // postmaster.pid is in our own temp folder, so this can only stop the
    // server this run started.
    if (existsSync(join(data, "postmaster.pid"))) pgCtl("-m", "immediate", "stop");
    rmSync(data, { recursive: true, force: true });
  }
  process.on("exit", stopNow);

  execFileSync(
    join(bin, "initdb"),
    ["-D", data, "-U", "test", "--auth=trust", "--encoding=UTF8",
      // Neon sorts text this way.
      "--locale-provider=builtin", "--builtin-locale=C.UTF-8", "--no-sync"],
    { env, stdio: "pipe" },
  );
  const port = await freePort();
  const settings = [
    `-p ${port}`,
    "-c listen_addresses=127.0.0.1",
    "-c unix_socket_directories=''",
    "-c timezone=UTC",
    // Nothing here outlives the run, so don't wait for the disk.
    "-c fsync=off",
    "-c max_connections=200",
  ].join(" ");
  pgCtl("-o", settings, "-l", join(data, "server.log"), "start");

  const adapter = await startNeonAdapter(port);
  process.env.TEST_DB_ADAPTER_URL = adapter.url;
  createRequire(import.meta.url)(REDIRECT);

  // Migrated once; createDatabase() copies it.
  await admin(port, "CREATE DATABASE template_migrated");
  await migrateDatabase(databaseUrl("template_migrated"));
  await adapter.release("template_migrated");

  return {
    port,
    createDatabase: (name: string) => createDatabase(port, name),
    // What a child process needs for its Neon driver to reach this Postgres.
    childEnv: {
      TEST_DB_ADAPTER_URL: adapter.url,
      NODE_OPTIONS: [process.env.NODE_OPTIONS, `--require=${REDIRECT}`].filter(Boolean).join(" "),
    },
    async stop() {
      await adapter.close();
      stopNow();
      process.off("exit", stopNow);
    },
  };
}
