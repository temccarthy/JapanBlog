# Tasks: Edit Conflicts Across Devices

- [x] T001 `lib/db/schema.ts` add `revision`; `drizzle-kit generate`; `npm run db:migrate:e2e`
- [x] T002 `lib/actions/content.ts` revision-gated save, `savedRevision`, `getContentRevision`
- [x] T003 `EditPostForm` baseline revision, hidden field, conflict banner, autosave/button gating
- [x] T004 `EditPostSync` wrapper and the visibility check in `EditPostClient`
- [x] T005 e2e spec for stale-save refusal and in-place refresh
- [x] T006 Browser check (via the e2e spec in Chromium), lint, tsc, unit tests, full e2e suite
- [x] T007 Bump version, commit
- [x] T008 Human runs `npm run db:migrate` for prod before deploying, and confirms the migration row counts match the E2E branch (both 18, checked 2026-11-27)
