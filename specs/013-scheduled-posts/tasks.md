# Tasks: Scheduled Posts

Derived from [plan.md](plan.md) and [spec.md](spec.md). `[P]` marks tasks
that touch disjoint files and can be done in any order relative to other
`[P]` tasks in the same phase — everything else is sequential as listed.

## Phase 1: Schema + migration

- [x] T001 `lib/db/schema.ts` — add the nullable `scheduledAt` column to
      `posts`, with the comment from plan §2. No index, no CHECK constraint.
- [x] T002 `npx drizzle-kit generate`, and confirm the SQL is the one
      additive column. Nothing is applied yet.
- [x] T003 `npm run db:migrate:e2e` (plan §2). Production is applied at T027,
      not here.

## Phase 2: Publishing core

Depends on Phase 1.

- [x] T004 `lib/publishing.ts` — move `claimNotificationAndSend` and
      `revalidateContentPaths` out of `lib/actions/content.ts` unchanged,
      comments included, and import them back. A Publish click behaves
      exactly as before (plan §3).
- [x] T005 `lib/publishing.ts` — add `publishDueContent()`: the single
      `UPDATE … RETURNING`, then claim and revalidate each row in a per-item
      try/catch (plan §3). No `requireAuthor()` here, and nothing from this
      module gets re-exported through a `"use server"` file.

## Phase 3: Timer + route

Depends on Phase 2.

- [x] T006 `lib/schedule-timer.ts` — `armPublishTimer` (a `fetch` to QStash
      with `Upstash-Not-Before` at the scheduled time plus 30 seconds, and the
      forwarded bearer header) and `rearmUpcomingTimers` (drafts scheduled in
      the next 6 days). Skip with a log line outside production; throw in
      production if `QSTASH_TOKEN` is missing (plan §4).
- [x] T007 `app/api/cron/publish-scheduled/route.ts` — POST only, no input,
      500 if `SCHEDULED_PUBLISH_SECRET` is unset, 401 on a wrong bearer,
      500 on failure so QStash retries (plan §5).
- [x] T008 `proxy.ts` — add `api/cron/publish-scheduled` to the matcher
      exclusions and extend the comment above it (plan §5).
- [x] T009 `app/api/cron/digests/route.ts` — run `publishDueContent()` then
      `rearmUpcomingTimers()` before the digests, each with its own try/catch
      and `results` entry (plan §5).
- [ ] T010 [P] `.env.example` — document `QSTASH_TOKEN`,
      `SCHEDULED_PUBLISH_SECRET` and the optional `QSTASH_URL` (plan §9).
- [x] T011 [P] `lib/digest-send.ts` — add the `originalPublishedAt` filter to
      `runReaderDigestIfDue`, so a moved-back item doesn't reach weekly
      subscribers twice (plan §6).

## Phase 4: Server Actions

Depends on Phases 1 and 3.

- [ ] T012 [P] `lib/schedule-time.ts` — `parseScheduledAt` with its two
      messages (plan §7).
- [ ] T013 [P] `tests/unit/schedule-time.test.ts` — a future moment, a past
      one, exactly now, empty, garbage, and an offset string resolving to the
      right moment (plan §11).
- [ ] T014 `lib/actions/content.ts` — the private schedule helper: the guarded
      `UPDATE`, a re-read on zero rows for the right message, and on an arming
      failure clearing `scheduled_at` and returning the retry message. A
      failed reschedule says the old time was cleared too (plan §7).
- [ ] T015 `lib/actions/content.ts` — the `"schedule"` intent on
      `saveOrPublishContent`, with `parseScheduledAt` running before any
      write; new `scheduleContent` and `cancelSchedule`; `scheduledAt: null`
      on `publishContent` and the publish branch. All call `requireAuthor()`
      (plan §7).
- [ ] T016 `lib/actions/posts.ts` and `lib/actions/galleries.ts` — the usual
      one-line wrappers (plan §7).

## Phase 5: UI

Depends on Phase 4.

- [ ] T017 [P] `lib/format-date.ts` and `components/ScheduledLabel.tsx` —
      `formatScheduledTime`, then the label in the device's zone via
      `useSyncExternalStore` with a plain "Scheduled" server snapshot, plus
      the overdue "going out shortly" state (plan §8).
- [ ] T018 [P] `components/ScheduleDialog.tsx` — native `<dialog>` with
      `datetime-local`, the zone line, the hidden `scheduledAt` moment, a JS
      check on confirm (no `required` or `min`), and the "Reschedule" and
      "Cancel schedule" states (plan §8).
- [ ] T019 `app/(authenticated)/admin/posts/[id]/edit/` — `EditPostForm`
      gets the split button, the `intent=schedule` submit, `pendingIntent`,
      Cancel via `formAction`, and the time in the bar on both widths;
      `page.tsx` and `EditPostClient` pass `scheduledAt` down. Check that Save
      and autosave still work with the closed dialog in the form (plan §8).
- [ ] T020 `app/(authenticated)/admin/page.tsx` — a small client component
      for Publish, the arrow and the dialog, with `useActionState` for inline
      errors and no redirect. The "Draft" line becomes `ScheduledLabel`
      (plan §8).
- [ ] T021 [P] `app/(authenticated)/posts/[id]/page.tsx` and
      `galleries/[id]/page.tsx` — add `ScheduledLabel` to the author's preview
      banner (plan §8).

## Phase 6: E2E specs

Depends on Phases 3 and 4.

- [ ] T022 Give the test server a fixture `SCHEDULED_PUBLISH_SECRET`, in
      `tests/e2e/fixtures.ts` and wherever Playwright's `webServer` and
      `scripts/run-e2e-dev.sh` set their env. Neither sets a cron secret
      today, and the route returns 500 without one.
- [ ] T023 `tests/e2e/` — no secret and a wrong secret return 401 and publish
      nothing (`access-control.spec.ts`); a scheduled draft is hidden from a
      reader on the timeline and by direct link (`post-visibility.spec.ts`,
      `gallery-visibility.spec.ts`); two concurrent route calls publish a due
      item once with one claim, alongside
      `publish-notification-concurrency.spec.ts`; a future draft isn't
      published by a route call (plan §11).

## Phase 7: Verify + ship

- [ ] T024 `npm test`, `npm run lint`, `npm run build` all green.
- [ ] T025 Manual pass in a real browser against `scripts/run-e2e-dev.sh`, on
      phone and desktop viewports, with the route called by hand, covering
      every manual bullet in plan §11.
- [ ] T026 `npm run test:e2e` green, reporting any failure rather than
      assuming it's pre-existing.
- [ ] T027 Human steps before deploying, in this order (plan §9):
  - [x] Upstash account and token.
  - [x] Generate the secret.
  - [x] Add both to Vercel production.
  - [ ] `npm run db:migrate`.
  - [ ] Confirm the `drizzle.__drizzle_migrations` row counts match between
        the two databases.
  - [ ] Bump `package.json`'s version to 1.19.0 (minor — a whole feature).
- [ ] T028 After deploying, the one real QStash check: a throwaway draft with
      "skip notification" on, scheduled about 5 minutes out, publishes on its
      own. Also confirm QStash accepts an `Upstash-Not-Before` near 6 days
      out; if it doesn't, stop and revisit plan §4. Delete the draft
      (plan §11).
