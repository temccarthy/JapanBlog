# Tasks: Subscriptions & Notifications

Derived from [plan.md](plan.md) and [spec.md](spec.md). Tasks are ordered so each phase's
prerequisites are complete before it starts. `[P]` marks tasks that touch disjoint files and
can be done in any order relative to other `[P]` tasks in the same phase — everything else
is sequential as listed.

## Phase 0: Remote setup (human, not an agent — see plan §1)

- [ ] T000 Verify a sending domain in Resend, set `RESEND_API_KEY`, `RESEND_FROM_EMAIL`,
      `AUTHOR_NOTIFICATION_EMAIL`, `CRON_SECRET` in the Vercel project's env vars

## Phase 1: Data model

- [ ] T001 `lib/db/schema.ts` — `subscriptions` table (plan §2)
- [ ] T002 [P] `lib/db/schema.ts` — `notificationSettings` singleton table (plan §2)
- [ ] T003 [P] `lib/db/schema.ts` — `subscriptionAttempts` table, mirrors `commentAttempts`
- [ ] T004 [P] `lib/db/schema.ts` — `posts.skipNotification` and `posts.notifiedAt` columns
- [ ] T005 Generate and run the migration (direct/unpooled connection, per
      `drizzle.config.ts`), against both the real DB and the E2E branch

## Phase 2: Pure helpers (no DB, unit-tested)

- [ ] T006 [P] `lib/subscription-token.ts` — `generateToken()`
      (`crypto.randomBytes(32).toString("base64url")`)
- [ ] T007 [P] `lib/normalize-email.ts` — trim + lowercase; `tests/unit/normalize-email.test.ts`
- [ ] T008 [P] `lib/email-excerpt.ts` — `excerptFromMarkdown()` (plan §7); strips Markdown
      syntax, collapses whitespace, truncates at a word boundary with ellipsis;
      `tests/unit/email-excerpt.test.ts`
- [ ] T009 [P] `lib/digest-schedule.ts` — `isDigestDue()` (plan §6); weekly day-of-week
      match, minimum-elapsed-time guard, null-`lastSentAt` always due;
      `tests/unit/digest-schedule.test.ts` — cover both cadences, day mismatch,
      jitter-window double-fire, first-run

## Phase 3: Email infrastructure

Depends on Phase 0 (needs real Resend credentials to smoke-test, though templates/unit
logic don't). Each template (T012-T017) gets drafted and a rendered preview shared for
review before it's wired into any send path — copy and layout aren't decided in the plan,
see plan §7.

- [ ] T010 Add `resend` and `@react-email/components` dependencies
- [ ] T011 `lib/email.ts` — Resend client wrapper: `sendBatch()`, `sendOne()`, both
      accepting a `List-Unsubscribe`/`List-Unsubscribe-Post` header pair for `sendBatch`
- [ ] T012 [P] `lib/emails/ConfirmSubscriptionEmail.tsx`
- [ ] T013 [P] `lib/emails/ManagementLinkEmail.tsx` (doubles as the "resend my link" email)
- [ ] T014 [P] `lib/emails/PostNotificationEmail.tsx`
- [ ] T015 [P] `lib/emails/PostDigestEmail.tsx`
- [ ] T016 [P] `lib/emails/CommentNotificationEmail.tsx`
- [ ] T017 [P] `lib/emails/CommentDigestEmail.tsx`

## Phase 4: Reader-facing Server Actions

Depends on Phase 1 (tables), Phase 2 (token/normalize), Phase 3 (send + templates).

- [ ] T018 `lib/actions/subscriptions.ts` `subscribe(prevState, formData)` — normalize
      email, validate frequency, insert-unconfirmed-and-email / update-frequency /
      resend-confirmation branches (plan §4)
- [ ] T019 `lib/actions/subscriptions.ts` `confirmSubscription(token)`
- [ ] T020 `lib/actions/subscriptions.ts` `updateSubscriptionByToken(token, frequency)`
- [ ] T021 `lib/actions/subscriptions.ts` `unsubscribeByToken(token)`
- [ ] T022 `lib/actions/subscriptions.ts` `resendManagementLink(prevState, formData)` —
      same generic success message on hit or miss (plan §4)

## Phase 5: Public routes

Depends on Phase 4.

- [ ] T023 `proxy.ts` — exempt `/subscriptions/confirm` and `/subscriptions/manage` from
      the session gate (plan §3)
- [ ] T024 [P] `app/subscriptions/confirm/page.tsx` — reads `?token=`, calls
      `confirmSubscription`, shows result
- [ ] T025 [P] `app/subscriptions/manage/page.tsx` — reads `?token=`, shows current
      frequency + change/unsubscribe form + inline "resend my link" mini-form

## Phase 6: Subscribe UI (authenticated)

Depends on Phase 4.

- [ ] T026 `app/(authenticated)/subscriptions/page.tsx` — subscribe form (email +
      frequency), including the honeypot field (plan §8)
- [ ] T027 `components/SiteNav.tsx` — add a "Subscribe"/"Notifications" nav item, visible
      to both roles

## Phase 7: Subscribe-form abuse guard

Depends on Phase 1 (subscription_attempts table), mirrors 002-replies' comment rate limiter.

- [ ] T028 `lib/subscription-rate-limit.ts` — `isRateLimited()` pure cadence check (lower
      threshold than comments', e.g. 3/5min); `tests/unit/subscription-rate-limit.test.ts`
- [ ] T029 `lib/actions/subscriptions.ts` `subscribe` — IP-based rate-limit check before
      other work; honeypot short-circuit

## Phase 8: Publish-notification trigger

Depends on Phase 3 (send path), Phase 1 (notifiedAt/skipNotification columns).

- [ ] T030 `lib/actions/subscriptions.ts` (or `lib/notifications.ts`) —
      `notifyPostPublished(postId)`: loads confirmed `immediate`-frequency subscribers,
      builds excerpt via `excerptFromMarkdown`, sends via `sendBatch`
- [ ] T031 `lib/actions/posts.ts` `publishPost` — atomic `notifiedAt` claim
      (`WHERE publishedAt IS NOT NULL AND notifiedAt IS NULL`), calls
      `notifyPostPublished` when claimed and not `skipNotification` (plan §5)
- [ ] T032 `lib/actions/posts.ts` `saveOrPublishPost` — same atomic claim on the
      `publish` branch, called before the `redirect()`
- [ ] T033 Edit-post form — `skipNotification` checkbox, wired into
      `saveOrPublishPost`'s update

## Phase 9: Comment-notification trigger (instant)

Depends on Phase 3.

- [ ] T034 `lib/actions/comments.ts` `createComment` — after insert, if
      `notificationSettings.commentFrequency === "instant"`, send
      `CommentNotificationEmail` to `AUTHOR_NOTIFICATION_EMAIL` via `sendOne`

## Phase 10: Digest cron

Depends on Phase 2 (`isDigestDue`), Phase 3 (send + templates), Phase 1 (settings table).

- [ ] T035 `vercel.json` — single daily cron entry (plan §6)
- [ ] T036 `app/api/cron/digests/route.ts` — `CRON_SECRET` bearer check, reader-digest and
      author-comment-digest checks (either/both/neither can fire per invocation), atomic
      claim-then-send per digest type (plan §6)
- [ ] T037 `proxy.ts` — exempt `/api/cron/digests` from the session gate matcher, same
      shape as the existing `api/photos/upload` exclusion

## Phase 11: Admin UI

Depends on Phase 4 (reader admin actions), Phase 10 (settings actions).

- [ ] T038 `lib/actions/notification-settings.ts` — `updateAuthorCommentSettings()`,
      `updateReaderDigestSchedule()`, both `requireAuthor()`
- [ ] T039 `lib/actions/subscriptions.ts` — `adminListSubscriptions()`,
      `adminAddSubscription()`, `adminUpdateSubscription()`, `adminDeleteSubscription()`,
      all `requireAuthor()`
- [ ] T040 `app/(authenticated)/admin/subscriptions/page.tsx` — subscriptions table +
      add/edit/delete forms
- [ ] T041 Same page — notification-settings panel (author comment frequency + day-when-
      weekly, reader digest day)
- [ ] T042 `app/(authenticated)/admin/page.tsx` — button to `/admin/subscriptions`, next
      to `NewPostButton`

## Phase 12: Bounce handling

Depends on Phase 0 (Resend webhook needs a live domain to configure against).

- [ ] T043 `app/api/webhooks/resend/route.ts` — verify Resend's webhook signature; on a
      verified hard-bounce event, delete the matching `subscriptions` row
- [ ] T044 `proxy.ts` — exempt `/api/webhooks/resend` from the session gate matcher

## Phase 13: E2E coverage

Depends on all above.

- [ ] T045 [P] `tests/e2e/db-helpers.ts` — fixtures for a confirmed/unconfirmed
      subscription, direct insert bypassing the Server Actions (matches
      `createTestPost`/`createTestComment`'s pattern); mock/stub the Resend client
      boundary so no test depends on a real send
- [ ] T046 [P] `tests/e2e/subscription-token-flow.spec.ts` — confirm a pending
      subscription via its token; manage (change frequency, unsubscribe) via its token;
      an invalid/unknown token shows the generic error, not a crash
- [ ] T047 [P] `tests/e2e/publish-notification-concurrency.spec.ts` — fires a concurrent
      double-publish-click and asserts the notification send happens exactly once
      (mirrors `comment-rate-limit-concurrency.spec.ts`'s approach, same bug class)

## Phase 14: Manual verification

Depends on Phase 13. Verified against the E2E Neon branch (`scripts/run-e2e-dev.sh`).

- [ ] T048 Full loop: subscribe → confirm → publish a post → receive notification →
      manage (change frequency) → unsubscribe
- [ ] T049 Admin: add/edit/delete a subscription manually; confirm an author-added
      subscription skips confirmation
- [ ] T050 Author comment notifications at each frequency setting (instant/daily/weekly/off)
- [ ] T051 Publish a post with `skipNotification` checked; confirm no reader email sends
- [ ] T052 Trigger the cron route manually (with the correct `CRON_SECRET`); confirm
      digests only send when due and `lastSentAt` advances correctly
- [ ] T053 Send a test bounce event to the webhook (Resend's test-event tooling); confirm
      the subscription is removed
