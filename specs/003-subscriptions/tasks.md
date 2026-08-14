# Tasks: Subscriptions & Notifications

Derived from [plan.md](plan.md) and [spec.md](spec.md). Tasks are ordered so each phase's
prerequisites are complete before it starts. `[P]` marks tasks that touch disjoint files and
can be done in any order relative to other `[P]` tasks in the same phase — everything else
is sequential as listed.

## Phase 0: Remote setup (human, not an agent — see plan §1)

- [x] T000 Verify a sending domain in Resend, set `RESEND_API_KEY`, `RESEND_FROM_EMAIL`,
      `CRON_SECRET` in the Vercel project's env vars (`AUTHOR_EMAIL` already exists)
- [ ] T000a Register the `email.bounced` webhook endpoint in Resend's dashboard
      (`https://<production-domain>/api/webhooks/resend`), set the resulting signing
      secret as `RESEND_WEBHOOK_SECRET` in Vercel's env vars (plan §8)

## Phase 1: Data model

- [x] T001 `lib/db/schema.ts` — `subscriptions` table (plan §2)
- [x] T002 [P] `lib/db/schema.ts` — `notificationSettings` singleton table (plan §2)
- [x] T003 [P] `lib/db/schema.ts` — `subscriptionAttempts` table, mirrors `commentAttempts`
- [x] T004 [P] `lib/db/schema.ts` — `posts.skipNotification` and `posts.notifiedAt` columns
- [x] T005 Generate and run the migration (direct/unpooled connection, per
      `drizzle.config.ts`), against both the real DB and the E2E branch

## Phase 2: Pure helpers (no DB, unit-tested)

- [x] T006 [P] `lib/subscription-token.ts` — `generateToken()`
      (`crypto.randomBytes(32).toString("base64url")`)
- [x] T007 [P] `lib/normalize-email.ts` — trim + lowercase; `tests/unit/normalize-email.test.ts`
- [x] T008 [P] `lib/email-excerpt.ts` — `excerptFromMarkdown()` (plan §7); strips Markdown
      syntax, collapses whitespace, truncates at a word boundary with ellipsis;
      `tests/unit/email-excerpt.test.ts`
- [x] T009 [P] `lib/digest-schedule.ts` — `isDigestDue()` (plan §6); weekly day-of-week
      match, minimum-elapsed-time guard, null-`lastSentAt` always due;
      `tests/unit/digest-schedule.test.ts` — cover both cadences, day mismatch,
      jitter-window double-fire, first-run

## Phase 3: Email infrastructure

Depends on Phase 0 (needs real Resend credentials to smoke-test, though templates/unit
logic don't). Each template (T012-T017) gets drafted and a rendered preview shared for
review before it's wired into any send path — copy and layout aren't decided in the plan,
see plan §7.

- [x] T010 Add `resend` and `@react-email/components` dependencies
- [x] T011 `lib/email.ts` — Resend client wrapper: `sendBatch()`, `sendOne()`, both
      accepting a `List-Unsubscribe`/`List-Unsubscribe-Post` header pair for `sendBatch`
- [x] T012 [P] `lib/emails/ConfirmSubscriptionEmail.tsx`
- [x] T013 [P] `lib/emails/ManagementLinkEmail.tsx` (doubles as the "resend my link" email)
- [x] T014 [P] `lib/emails/PostNotificationEmail.tsx`
- [x] T015 [P] `lib/emails/PostDigestEmail.tsx`
- [x] T016 [P] `lib/emails/CommentNotificationEmail.tsx`
- [x] T017 [P] `lib/emails/CommentDigestEmail.tsx`

## Phase 4: Reader-facing Server Actions

Depends on Phase 1 (tables), Phase 2 (token/normalize), Phase 3 (send + templates).

- [x] T018 `lib/actions/subscriptions.ts` `subscribe(prevState, formData)` — normalize
      email, validate frequency, insert-unconfirmed-and-email / update-frequency /
      resend-confirmation branches (plan §4)
- [x] T019 `lib/actions/subscriptions.ts` `confirmSubscription(token)`
- [x] T020 `lib/actions/subscriptions.ts` `updateSubscriptionByToken(token, frequency)`
- [x] T021 `lib/actions/subscriptions.ts` `unsubscribeByToken(token)`
- [x] T022 `lib/actions/subscriptions.ts` `resendManagementLink(prevState, formData)` —
      same generic success message on hit or miss (plan §4)

## Phase 5: Public routes

Depends on Phase 4.

- [x] T023 `proxy.ts` — exempt `/subscriptions/confirm` and `/subscriptions/manage` from
      the session gate (plan §3)
- [x] T024 [P] `app/subscriptions/confirm/page.tsx` — reads `?token=`, calls
      `confirmSubscription`, shows result
- [x] T025 [P] `app/subscriptions/manage/page.tsx` — reads `?token=`, shows current
      frequency + change/unsubscribe form + inline "resend my link" mini-form

## Phase 6: Subscribe UI (authenticated)

Depends on Phase 4.

- [x] T026 `app/(authenticated)/subscriptions/page.tsx` — subscribe form (email +
      frequency), including the honeypot field (plan §8)
- [x] T027 `components/SiteNav.tsx` — add a "Subscribe"/"Notifications" nav item, visible
      to both roles

## Phase 7: Subscribe-form abuse guard

Depends on Phase 1 (subscription_attempts table), mirrors 002-replies' comment rate limiter.

- [x] T028 `lib/subscription-rate-limit.ts` — `isRateLimited()` pure cadence check (lower
      threshold than comments', e.g. 3/5min); `tests/unit/subscription-rate-limit.test.ts`
- [x] T029 `lib/actions/subscriptions.ts` `subscribe` — IP-based rate-limit check before
      other work; honeypot short-circuit

## Phase 8: Publish-notification trigger

Depends on Phase 3 (send path), Phase 1 (notifiedAt/skipNotification columns).

- [x] T030 `lib/actions/subscriptions.ts` (or `lib/notifications.ts`) —
      `notifyPostPublished(postId)`: loads confirmed `immediate`-frequency subscribers,
      builds excerpt via `excerptFromMarkdown`, sends via `sendBatch`
- [x] T031 `lib/actions/posts.ts` `publishPost` — atomic `notifiedAt` claim
      (`WHERE publishedAt IS NOT NULL AND notifiedAt IS NULL`), calls
      `notifyPostPublished` when claimed and not `skipNotification` (plan §5)
- [x] T032 `lib/actions/posts.ts` `saveOrPublishPost` — same atomic claim on the
      `publish` branch, called before the `redirect()`
- [x] T033 Edit-post form — `skipNotification` checkbox, wired into
      `saveOrPublishPost`'s update

## Phase 9: Comment-notification trigger (instant)

Depends on Phase 3.

- [x] T034 `lib/actions/comments.ts` `createComment` — after insert, if
      `notificationSettings.commentFrequency === "instant"`, send
      `CommentNotificationEmail` to `AUTHOR_EMAIL` via `sendOne`

## Phase 10: Digest cron

Depends on Phase 2 (`isDigestDue`), Phase 3 (send + templates), Phase 1 (settings table).

- [x] T035 `vercel.json` — single daily cron entry (plan §6)
- [x] T036 `app/api/cron/digests/route.ts` — `CRON_SECRET` bearer check, reader-digest and
      author-comment-digest checks (either/both/neither can fire per invocation), atomic
      claim-then-send per digest type (plan §6)
- [x] T037 `proxy.ts` — exempt `/api/cron/digests` from the session gate matcher, same
      shape as the existing `api/photos/upload` exclusion

## Phase 11: Admin UI

Depends on Phase 4 (reader admin actions), Phase 10 (settings actions).

- [x] T038 `lib/actions/notification-settings.ts` — `updateAuthorCommentSettings()`,
      `updateReaderDigestSchedule()`, both `requireAuthor()`
- [x] T039 `lib/actions/subscriptions.ts` — `adminListSubscriptions()`,
      `adminAddSubscription()`, `adminUpdateSubscription()`, `adminDeleteSubscription()`,
      all `requireAuthor()`
- [x] T040 `app/(authenticated)/admin/subscriptions/page.tsx` — subscriptions table +
      add/edit/delete forms
- [x] T041 Same page — notification-settings panel (author comment frequency + day-when-
      weekly, reader digest day)
- [x] T042 `app/(authenticated)/admin/page.tsx` — button to `/admin/subscriptions`, next
      to `NewPostButton`

## Phase 12: Bounce handling

Depends on Phase 0 (Resend webhook needs a live domain to configure against).

- [x] T043 `app/api/webhooks/resend/route.ts` — verify Resend's webhook signature; on a
      verified hard-bounce event, delete the matching `subscriptions` row
- [x] T044 `proxy.ts` — exempt `/api/webhooks/resend` from the session gate matcher

## Phase 13: E2E coverage

Depends on all above.

- [x] T045 [P] `tests/e2e/db-helpers.ts` — `createTestSubscription()`, direct insert
      bypassing the Server Actions (matches `createTestPost`/`createTestComment`'s
      pattern); `resetDb()` extended to clear subscriptions/subscriptionAttempts and
      reset the notificationSettings singleton to defaults. No explicit Resend mock
      needed — the test webServer (playwright.config.ts) already has no real Resend
      credentials, so every send path exercises its real graceful-failure branch
      (`describeMutationError`/try-catch) instead of a stubbed success.
- [x] T046 [P] `tests/e2e/subscription-token-flow.spec.ts` — confirm a pending
      subscription via its token (including with a fresh no-cookie browser context, since
      that's the real shape of clicking an emailed link); manage (change frequency,
      unsubscribe) via its token; an invalid/unknown token shows the generic error on
      both routes, not a crash
- [x] T047 [P] `tests/e2e/publish-notification-concurrency.spec.ts` — fires 5 concurrent
      Publish clicks on the same draft. Revised from "asserts the send happens exactly
      once": the claim (`UPDATE posts SET notified_at ... WHERE notified_at IS NULL`) is
      a single-row conditional UPDATE, which Postgres already serializes via ordinary
      row-level locking (unlike comment-rate-limit's subquery-COUNT pattern, there's no
      actual race to catch here), so there's no send-count to observe black-box without
      dedicated instrumentation. Asserts what's real and observable instead: every
      concurrent tab lands on the published post with no crash, and `notifiedAt` ends up
      set.

## Phase 14: Manual verification

Depends on Phase 13. Verified against the E2E Neon branch (`scripts/run-e2e-dev.sh`).

- [x] T048 Full loop: subscribe → confirm → publish a post → receive notification →
      manage (change frequency) → unsubscribe. Subscribe/confirm/publish/receive done by
      the human against real Resend + the real DB (localhost:3000); manage/unsubscribe
      covered by tests/e2e/subscription-token-flow.spec.ts against the E2E branch.
- [x] T049 Admin: add/edit/delete a subscription manually via the browser (E2E branch) —
      add shows Confirmed immediately (no confirmation email), edit persists a frequency
      change, delete removes the row
- [x] T050 Author comment notifications: instant verified in Phase 9 (send attempted,
      gracefully fails without Resend creds); daily verified here — posting a comment
      while `commentFrequency = "daily"` produces no instant-send attempt at all
- [x] T051 Publish a post with `skipNotification` checked vs. unchecked, same confirmed
      subscriber present for both: the unchecked post attempts `notifyPostPublished`
      (visible in the server log), the checked one produces no such attempt whatsoever
- [x] T052 Triggered the cron route manually with the correct `CRON_SECRET` in Phase 10 —
      a genuinely due digest gathered its content and claimed its window; re-triggering
      immediately after showed `lastSentAt` had advanced (no longer due, no double-send)
- [x] T053 Hand-signed a real Svix payload (matching Resend's `email.bounced` shape) with
      a temporary test secret in Phase 12 — missing headers → 400, wrong signature → 401,
      valid signature with a Permanent bounce → 200 and the subscription actually deleted
