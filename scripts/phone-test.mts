// The phone test (npm run test:phone): the finished build, as family sees it.
//
// `next build` and `next start` both load .env.local, which holds the real
// email and photo storage keys. So the build is made from a copy of the
// working tree with no .env* file in it, given only fixture values and a
// throwaway database, and deleted afterwards.
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
  AUTHOR_PASSWORD_HASH,
  READER_PASSWORD_HASH,
  SCHEDULED_PUBLISH_SECRET,
  SESSION_SECRET,
} from "../tests/e2e/fixtures.ts";
import { startPostgres } from "./test-db/postgres.mts";

const PORT = 3104;

const isEnvFile = (path: string) => basename(path).startsWith(".env");

// Tracked files, and new ones git isn't ignoring, as they are on disk now.
function copyWorkingTree(to: string) {
  const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    encoding: "utf8",
  }).split("\0");
  for (const file of files) {
    if (!file || isEnvFile(file) || !existsSync(file)) continue;
    mkdirSync(join(to, dirname(file)), { recursive: true });
    cpSync(file, join(to, file));
  }
  // A clone: instant on a Mac's filesystem, and takes no space.
  execFileSync("cp", ["-c", "-R", "node_modules", join(to, "node_modules")]);

  const found = readdirSync(to, { recursive: true, encoding: "utf8" }).filter(
    (path) => !path.startsWith("node_modules") && isEnvFile(path),
  );
  if (found.length > 0) throw new Error(`Env files in the build copy: ${found.join(", ")}`);
}

let running: ChildProcess | undefined;
let cancelled = false;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.on(signal, () => {
    cancelled = true;
    running?.kill("SIGINT");
  });
}

function start(command: string, args: string[], cwd: string, env: NodeJS.ProcessEnv) {
  const child = spawn(command, args, { cwd, env, stdio: "inherit" });
  running = child;
  const exit = new Promise<number>((resolve) => child.on("close", (code) => resolve(code ?? 1)));
  return { child, exit };
}

async function serverUp(exit: Promise<number>) {
  let ended = false;
  void exit.then(() => (ended = true));
  const deadline = Date.now() + 30_000;
  while (!ended && !cancelled && Date.now() < deadline) {
    try {
      if ((await fetch(`http://localhost:${PORT}/login`)).ok) return true;
    } catch {
      // Not listening yet.
    }
    await sleep(100);
  }
  return false;
}

async function run(copy: string) {
  copyWorkingTree(copy);
  const postgres = await startPostgres();
  let server: ReturnType<typeof start> | undefined;
  try {
    const url = await postgres.createDatabase("phone");
    // Built from nothing: no setting of this shell's reaches the site.
    const env = {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: process.env.TMPDIR,
      ...postgres.childEnv,
      NODE_ENV: "production" as const,
      NEXT_TELEMETRY_DISABLED: "1",
      DATABASE_URL: url,
      READER_PASSWORD_HASH,
      AUTHOR_PASSWORD_HASH,
      SESSION_SECRET,
      SCHEDULED_PUBLISH_SECRET,
    };
    const next = join(copy, "node_modules/.bin/next");

    if ((await start(next, ["build"], copy, env).exit) !== 0 || cancelled) return 1;
    server = start(next, ["start", "-p", String(PORT), "-H", "localhost"], copy, env);
    if (!(await serverUp(server.exit))) return 1;

    // The test itself runs from the real folder.
    return await start(
      "node_modules/.bin/playwright",
      ["test", "-c", "tests/phone/playwright.config.ts", ...process.argv.slice(2)],
      process.cwd(),
      { ...process.env, ...postgres.childEnv, E2E_DATABASE_URL: url },
    ).exit;
  } finally {
    if (server) {
      server.child.kill("SIGINT");
      await server.exit;
    }
    await postgres.stop();
  }
}

const copy = mkdtempSync(join(tmpdir(), "japan-phone-test-"));
let code = 1;
try {
  code = await run(copy);
} finally {
  rmSync(copy, { recursive: true, force: true });
}
process.exit(cancelled ? 130 : code);
