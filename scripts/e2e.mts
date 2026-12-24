// The browser tests (npm run test:e2e).
//
// By default: a throwaway local Postgres, and three Playwright runs at the same
// time, each with its own site, database, port and folders. Arguments go to
// Playwright, and then only one run is started:
//   npm run test:e2e -- edit-conflicts
//
// --neon (npm run test:e2e:neon) checks against Neon's e2e branch instead,
// after applying any missing migrations there.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";
import { startPostgres } from "./test-db/postgres.mts";

const GROUPS = 3;
const FIRST_PORT = 3101;

const args = process.argv.slice(2).filter((arg) => arg !== "--neon");
const neon = process.argv.includes("--neon");

type Run = { group: number; child: ChildProcess; lines: string[]; exit: Promise<number> };
const runs: Run[] = [];
let cancelled = false;

// Ctrl-C reaches the runs by itself; this covers the launcher being signalled
// alone, and waits for them so their servers close before the database does.
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.on(signal, () => {
    if (cancelled) return;
    cancelled = true;
    for (const { child } of runs) child.kill("SIGINT");
  });
}

function start(group: number, playwrightArgs: string[], env: Record<string, string>, prefix: string) {
  const child = spawn("node_modules/.bin/playwright", ["test", ...playwrightArgs], {
    env: {
      ...process.env,
      ...(process.stdout.isTTY ? { FORCE_COLOR: "1" } : {}),
      ...env,
      E2E_GROUP: String(group),
      E2E_PORT: String(FIRST_PORT + group - 1),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const lines: string[] = [];
  for (const stream of [child.stdout, child.stderr]) {
    let partial = "";
    stream.setEncoding("utf8").on("data", (chunk: string) => {
      const parts = (partial + chunk).split("\n");
      partial = parts.pop()!;
      for (const line of parts) {
        lines.push(line);
        console.log(prefix + line);
      }
    });
    stream.on("end", () => partial && console.log(prefix + partial));
  }
  const exit = new Promise<number>((resolve) => child.on("close", (code) => resolve(code ?? 1)));
  const run = { group, child, lines, exit };
  runs.push(run);
  return run;
}

// Servers started together with empty build folders answer 500 (the fonts fail
// to download), so each one is up before the next starts.
async function serverUp(run: Run) {
  const url = `http://localhost:${FIRST_PORT + run.group - 1}/login`;
  let ended = false;
  void run.exit.then(() => (ended = true));
  const deadline = Date.now() + 130_000;
  while (!ended && !cancelled && Date.now() < deadline) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // Not listening yet.
    }
    await sleep(250);
  }
}

// Playwright lists its failures, numbered, after the tests. A run that failed
// some other way (its server didn't start) shows its last lines.
function failureReport({ lines }: Run) {
  const first = lines.findIndex((line) => /^\s+1\) /.test(stripVTControlCharacters(line)));
  return lines.slice(first === -1 ? -30 : first).join("\n");
}

async function neonCheck() {
  if (existsSync(".env.e2e")) process.loadEnvFile(".env.e2e");
  const url = process.env.E2E_DATABASE_URL;
  if (!url) {
    console.error("E2E_DATABASE_URL is not set in .env.e2e (Neon's e2e branch).");
    return 1;
  }
  console.log(`Neon check against ${new URL(url).host}`);
  const migrated = spawnSync(process.execPath, ["scripts/migrate.mts", "--e2e"], { stdio: "inherit" });
  if (migrated.status !== 0) return 1;
  return start(1, args, { E2E_DATABASE_URL: url, E2E_NEON_CHECK: "1" }, "").exit;
}

async function localRuns() {
  const postgres = await startPostgres();
  const groups = args.length > 0 ? 1 : GROUPS;
  try {
    for (let group = 1; group <= groups && !cancelled; group++) {
      const url = await postgres.createDatabase(`e2e_${group}`);
      const run = start(
        group,
        groups === 1 ? args : [`--shard=${group}/${groups}`],
        { ...postgres.childEnv, E2E_DATABASE_URL: url },
        groups === 1 ? "" : `[${group}] `,
      );
      if (group < groups) await serverUp(run);
    }
    const codes = await Promise.all(runs.map((run) => run.exit));
    const failed = runs.filter((_, i) => codes[i] !== 0);
    if (groups > 1 && failed.length > 0 && !cancelled) {
      for (const run of failed) {
        console.log(`\n=== Group ${run.group} failed ===\n${failureReport(run)}`);
      }
    }
    return failed.length > 0 ? 1 : 0;
  } finally {
    await postgres.stop();
  }
}

const code = await (neon ? neonCheck() : localRuns());
process.exit(cancelled ? 130 : code);
