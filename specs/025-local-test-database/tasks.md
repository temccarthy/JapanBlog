# Tasks: Local Test Database

Parts run in order. Each ends in one commit and can ship alone. No version
bumps. Nothing is pushed without asking.

## Part A: Local database

- [x] A001 Install `postgresql@17`; check `postgresql@16` holds nothing of the author's, then remove it; ask first if it does (plan A1)
- [x] A002 Add `pg` and `@types/pg` as dev dependencies; write `scripts/test-db/neon-adapter.mts` and `redirect-neon.cjs` (plan A2)
- [x] A003 `scripts/test-db/postgres.mts`: throwaway databases copied from a migrated template, always stopped and deleted on exit; share the migrate step with `scripts/migrate.mts`
- [x] A004 Port, build folder, sign-ins and output folder come from the environment; `tsconfig.json` and `eslint.config.mjs` know the new build folders (plan A3)
- [x] A005 `playwright.config.ts` and `db-helpers.ts` stop reading `.env.e2e` and explain what to run when no database is given
- [x] A006 `scripts/e2e.mts` with three groups started in turn, and one group when given arguments; point `test:e2e` at it. Include `--neon` (plan C2) here, so the Neon run is never lost
- [x] A007 `scripts/dev-scratch.mts` and `npm run dev:scratch`; delete `run-e2e-dev.sh` (plan A4)
- [x] A008 Work through plan A4's table of mentions, then `git grep -nE "3100|run-e2e-dev" -- ':!specs'`: every hit left means the scratch server
- [x] A009 Check: all browser tests pass locally and with `--neon`; a second run passes with the network off; Ctrl-C and a failing test leave no Postgres running; the scratch server starts empty, runs alongside the dev server and the tests, and leaves nothing behind; a `neon.tech` address is refused
- [x] A010 Lint, types, unit tests; commit

## Part B: Database tests

- [x] B001 `vitest.db.config.ts`, its setup files, `tests/db/fakes.ts`, shared insert helpers, `npm run test:db` (plan B1)
- [x] B002 `digests.test.ts`
- [x] B003 `photo-cleanup.test.ts`
- [x] B004 `daily-job.test.ts`
- [x] B005 `bounce-webhook.test.ts`
- [x] B006 Upload permission in `access-control.spec.ts`
- [x] B007 Break each covered rule once and see its test fail (plan B2)
- [x] B008 All checks; commit. If a test finds a real bug, report it and fix it in its own commit with a version bump

## Part C: When to run what

- [x] C001 `test:all` and `test:e2e:neon` commands (plan C1)
- [x] C002 Rewrite the testing and migration rules in `CLAUDE.md`; match `README.md` (plan C3)
- [x] C003 Constitution principle 5
- [x] C004 Update Claude's saved notes on the old setup
- [x] C005 Run `test:all` and `test:e2e:neon`; commit

## Part D: Phone test

- [ ] D001 `scripts/phone-test.mts`: a copy with no `.env*` files, built and served with fixture values only (plan D)
- [ ] D002 `tests/phone/reader.spec.ts` and its config; `npm run test:phone`
- [ ] D003 Add it to the end of `test:all`; list it in `CLAUDE.md` and `README.md`
- [ ] D004 Check the copy has no `.env*` file and is deleted afterwards
- [ ] D005 All checks; commit

## Finish

- [ ] F001 (Human) Decide what a failed digest should do (spec section 9)
- [ ] F002 Ask before pushing
