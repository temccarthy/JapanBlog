# Plan: Local Test Database

Four parts, one commit each, in spec order. File names below are the ones to
use.

Rules for every part:
- No change to `app/`, `components/` or `lib/`. If a test needs one, stop and
  ask.
- No version bump: nothing here ships (CLAUDE.md, Versioning).
- Keep every existing e2e scenario.
- Read the relevant guide in `node_modules/next/dist/docs/` before changing
  anything Next-specific (AGENTS.md).

## What was tried first
A throwaway version of this ran on 2026-12-23, on Postgres 16. Results the
plan relies on:

| Setup | Version | Time | Tests |
|---|---|---|---|
| Neon, one at a time | 2.3.0 | 146s | 49 pass |
| Local, one at a time | 2.3.0 | 71s | 49 pass |
| Local, 3 groups, one checkout, first run | 2.3.6 | 57s | 56 pass |

- The site's code needed no changes. An adapter of about 25 lines was enough,
  including for the SERIALIZABLE rate limit and database error codes.
- **Start the three servers one after another.** Started together with empty
  build folders, some or all of them answered 500 because the Google font
  failed to load. Started in turn, all three worked.
- `next dev` adds its build folder to `tsconfig.json`. Commit the entries for
  the new folders, or every run leaves the file changed.
- A production build took 15s, and signing in to it at phone size over
  `http://localhost` works.
- A weekly digest test calling `lib/send-content-emails.ts` directly ran in
  about half a second.

## Part A: Local database

### A1. Postgres 17
`brew install postgresql@17`. It isn't put on the PATH, so scripts look in
`$(brew --prefix postgresql@17)/bin`, or `TEST_PG_BIN` if set. When it's
missing or the wrong major version, stop and print the install command.

Then remove `postgresql@16`. It isn't running and its data folder appears to
hold only the default databases. Before removing it, start it, list its
databases, and list the tables in `postgres`. If there is anything of the
author's, stop and ask.

### A2. The adapter: `scripts/test-db/`
- `neon-adapter.mts`: a local HTTP server that takes the Neon driver's
  requests and runs them with `pg`. It handles single queries, batches in one
  transaction, the isolation-level, read-only and deferrable headers, array
  mode, and raw text values. Errors go back as status 400 with Postgres's
  `code`, `detail`, `constraint` and the other fields `NeonDbError` copies.
  The database name comes from the connection string header.
- `redirect-neon.cjs`: loaded into each test process with
  `NODE_OPTIONS=--require`. It wraps `fetch` so requests for the made-up host
  `db.test.invalid` go to the adapter, and throws on any request to
  `neon.tech`. That throw is the guard in the spec: a wrong connection string
  fails instead of reaching a real database.
- `postgres.mts`: start and stop.
  - `startPostgres()`: `initdb` in a new temp folder, free ports for
    Postgres and the adapter, listening on 127.0.0.1 only, with `fsync` off.
    Migrates one template database, then `createDatabase(name)` copies it,
    which is much faster than migrating each one.
  - It stops Postgres and deletes the folder on exit, on an error, and on
    Ctrl-C. Only ever stop the process this run started.

`scripts/migrate.mts` exports its migrate step so both share it.

### A3. The browser tests: `scripts/e2e.mts`
`npm run test:e2e` runs this instead of Playwright directly.

1. Start a throwaway Postgres with databases `e2e_1` to `e2e_3`.
2. Start the Playwright runs in turn: `--shard=1/3` on port 3101, wait for
   its `/login` to answer 200, then 2/3 on 3102, then 3/3 on 3103.
3. Prefix each line of output with its group, exit non-zero if any group
   fails, and print the failures again at the end.

Extra arguments go to Playwright. With any, run one group only, so
`npm run test:e2e -- edit-conflicts` works as expected.

Each group gets these as environment variables, replacing fixed values:

| What | Where it's fixed today | Becomes |
|---|---|---|
| Port | `tests/e2e/fixtures.ts` | `E2E_PORT` |
| Build folder | `playwright.config.ts` | `.next-e2e-test-<group>` |
| Saved sign-ins | `login-helper.ts` | `tests/e2e/.auth/<group>/` |
| Playwright output | default | `test-results/<group>/` |

Build folders are kept between runs, so later starts are quicker and don't
download fonts again. Add the three to `tsconfig.json`, and change the
`eslint.config.mjs` ignore to `.next-*/**`.

`playwright.config.ts` and `db-helpers.ts` stop reading `.env.e2e`. They use
`E2E_DATABASE_URL` as given and, if it's missing, say to use
`npm run test:e2e`. `resetDb()` deletes everything, so only a launcher
chooses its target. Update the comment on `workers: 1` too.

### A4. Servers and ports

| Port | What | Who | Database |
|---|---|---|---|
| 3000 | Dev server, `npm run dev` | The author | The real one |
| 3100 | Scratch server, `npm run dev:scratch` | Claude | Throwaway, local |
| 3101 to 3103 | Browser tests | `test:e2e` | Throwaway, local |
| 3101 | Neon check | `test:e2e:neon` | Neon's e2e branch |
| 3104 | Phone test (part D) | `test:phone` | Throwaway, local |

`scripts/dev-scratch.mts` replaces `scripts/run-e2e-dev.sh`: a throwaway
Postgres, port 3100, the same fixture passwords and `.next-e2e` build folder.
It starts empty. `--mock` loads the mock posts from `seed-e2e-mock.ts`, which
`scripts/design-check.mjs` needs because it finds pages by their titles;
`--many` passes through. Both are for Claude's design checks only.

Every current mention of port 3100 or the old script has to change or go:

| File | Change |
|---|---|
| `scripts/run-e2e-dev.sh` | Delete |
| `tests/e2e/fixtures.ts` | Port comes from `E2E_PORT` |
| `playwright.config.ts`, `next.config.ts`, `eslint.config.mjs` | Comments name the new scripts |
| `scripts/seed-e2e-mock.ts`, `scripts/design-check.mjs` | Header comments say `npm run dev:scratch -- --mock` |
| `CLAUDE.md` | Commands, the build-folder note, "Starting the servers", "Browser/manual testing", and Deployment's "no staging site" line |
| `README.md` | Test commands only; it doesn't mention the scratch server |

Older specs mention 3100 as a record of what was done then. Leave them.

## Part B: Database tests

### B1. Setup
`vitest.db.config.ts`, run by `npm run test:db`, includes
`tests/db/**/*.test.ts`. `npm test` keeps its own config and stays free of a
database.

- Global setup starts one throwaway Postgres.
- Per-file setup creates that file's own database and sets `DATABASE_URL`
  before anything imports `lib/db`, which reads it on import. Files can then
  run at the same time.
- Shared stand-ins in `tests/db/fakes.ts`, for the packages and not our own
  modules, so `lib/email.ts` and `lib/stored-media.ts` really run:
  - `resend`: records what would be sent, and can be told to fail
  - `@vercel/blob`: an in-memory list for `list` and `del`
  - `next/headers` and `next/cache`: no request exists outside the site
- Fixture values for `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `AUTHOR_EMAIL`,
  `CRON_SECRET` and `RESEND_WEBHOOK_SECRET`.
- Move the `createTest*` helpers' inserts somewhere both suites can use
  without changing what they do.

### B2. Tests
- `digests.test.ts`
  - Weekly: only confirmed weekly subscribers; not drafts, "don't notify"
    posts, older posts, or a republished post whose first publish was before
    the window; nothing on the first ever run; three runs at once send once.
  - Reply: to the author once; not the author's own or deleted replies;
    nothing when alerts are instant.
- `photo-cleanup.test.ts`, through `reclaim(now)`
  - Deletes an unused photo's row and both files, and a stray file.
  - Keeps a photo used by a post or gallery, a file under a day old, an
    unrecognised file, and an outside image.
  - Deletes nothing when no photo rows are read, or when more than a quarter
    of the files would go.
  - A photo attached between `planReclaim` and `carryOutReclaim` survives.
- `daily-job.test.ts`, calling the route's `GET`
  - 401 without or with a wrong secret, and nothing changes.
  - A due scheduled post is published and in the digest sent by the same run.
  - Photo storage failing is reported and the digest still goes.
- `bounce-webhook.test.ts`, calling the route's `POST` with requests signed
  by `svix`: permanent, temporary, and wrongly signed.

Upload permission needs a real sign-in, so it goes in the existing
`tests/e2e/access-control.spec.ts` as requests with no page: signed out and
reader are refused, the author gets a token. The test server gets a made-up
`BLOB_READ_WRITE_TOKEN`; the token is worked out locally and nothing is
uploaded.

After writing each file, break the rule it covers once, see the test fail,
and undo it.

## Part C: When to run what

### C1. Commands

| Command | Runs |
|---|---|
| `npm test` | Unit tests |
| `npm run test:db` | Database tests |
| `npm run test:e2e` | Browser tests, local |
| `npm run test:all` | Unit, then database, then browser, then the phone test once D lands |
| `npm run test:e2e:neon` | Browser tests against Neon |
| `npm run dev:scratch` | Claude's scratch server on 3100 |

`test:all` runs its steps in turn, quickest first, and stops at the first
failure.

### C2. The Neon check
`scripts/e2e.mts --neon`: read `.env.e2e`, run the e2e migration, then one
Playwright group on port 3101 with no adapter and no `neon.tech` guard. It
prints the host first. It's the only thing that still reads `.env.e2e`, apart
from `db:migrate:e2e`, which stays.

### C3. Docs
- `CLAUDE.md`: the commands, and "Keep the E2E database in sync with prod",
  which becomes "run the Neon check after a migration, a Neon or Drizzle
  upgrade, or a change to `lib/db/index.ts`". Add: run `test:all` before
  asking to push.
- `README.md`: its testing section says the same things.
- `specs/constitution.md` principle 5: name the database tests as a third
  kind, limited to code that deletes, emails or guards access.
- Claude's saved notes on the e2e database, syncing migrations and parallel
  runs, which all describe the old setup.

## Part D: Phone test
`scripts/phone-test.mts`, run by `npm run test:phone` and last in `test:all`.

- **Build from a copy without env files.** A production build and
  `next start` both load `.env.local`, which would give the test the real
  Resend and Blob keys. So copy the working tree's files, including new ones
  git isn't ignoring, into a temp folder, leaving out every `.env*`, and
  clone `node_modules` into it (`cp -c`, instant on a Mac). Stop if any
  `.env*` file is in the copy.
- Pass only fixture values and a throwaway database, then `next build` and
  `next start` on port 3104.
- `tests/phone/reader.spec.ts` with its own Playwright config and the
  `Pixel 7` device: sign in, open a seeded post from the timeline, tap its
  photo, see the full-screen viewer (the "Photo viewer" dialog), close it,
  post a reply and see it appear. The seeded photo is an image in `public/`,
  so it really loads.
- Delete the copy afterwards.
