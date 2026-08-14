# Plan: Subscriptions & Notifications

Technical plan for [spec.md](spec.md). See [constitution.md](../constitution.md) for the
cross-cutting principles this plan is answerable to,
[001-japan-blog-mvp/plan.md](../001-japan-blog-mvp/plan.md) for the stack this builds on
(Next.js App Router, Drizzle/Neon, iron-session auth, `proxy.ts` gate), and
[002-replies/plan.md](../002-replies/plan.md) for the comments table this reads from and
the atomicity lesson (§5a's rate-limit race fix) this plan applies proactively rather than
discovering the same way twice.

## 1. New Dependencies & Infra

- **Resend** (`resend` package) for sending, **`@react-email/components`** for templates —
  locked in per spec §6. Env vars: `RESEND_API_KEY`, `RESEND_FROM_EMAIL` (a verified
  sender address), `CRON_SECRET` (Vercel's standard convention for authenticating its own
  Cron requests — set the env var, Vercel sends `Authorization: Bearer <value>` on
  cron-triggered requests, the route handler checks it). The author's own comment
  notifications go to the existing `AUTHOR_EMAIL` env var (already used by the About page's
  contact info) rather than a new `AUTHOR_NOTIFICATION_EMAIL` — one author, one address,
  already configured; introducing a second env var for the same value would just be two
  sources of truth.
- **Domain verification in Resend is a remote, dashboard/DNS action** — out of scope for an
  agent to perform (touches third-party account config and DNS, not this repo). Flagged as
  a setup task for the human before any send-path code can run end-to-end; local dev and
  unit tests don't need it (email sending is mocked/stubbed in tests, see §8).
- **Vercel Cron**: confirmed via Vercel's own docs that the Hobby (free) plan allows cron
  jobs but caps them at once per job per day, with delivery only guaranteed within about an
  hour of the scheduled time, and the schedule is fixed in `vercel.json` at deploy time (no
  live reconfiguration) — this is why §6 below checks all due digests from a single daily
  cron run rather than exposing an admin-editable exact hour (there's only ever one moment
  a day this can fire anyway, so a "what time" picker would control nothing real).

## 2. Data Model

**`subscriptions`** (reader post-notification subscriptions) — new table:
- `id` — `uuid`, `defaultRandom()`.
- `email` — `text`, not null, `.unique()`. Always stored trimmed + lowercased (normalized
  at the point of insert, in the Server Action) so the unique constraint doesn't need a
  functional/expression index — matches this codebase's existing preference for
  application-level normalization over DB-level cleverness.
- `frequency` — `text`, not null, default `'immediate'`. Allowed values `'immediate' |
  'weekly'` (spec's own wording), validated in the application layer via a TS union, not a
  DB `CHECK` — consistent with how `role` is never DB-enforced either; this schema has no
  precedent of `CHECK` constraints or `pgEnum`, so this doesn't introduce one.
- `managementToken` — `text`, not null, `.unique()`. Generated via
  `crypto.randomBytes(32).toString("base64url")` (`lib/subscription-token.ts`) — 256 bits,
  unguessable, the sole credential for the self-service page per spec §5.
- `confirmedAt` — `timestamp` with timezone, nullable. Null until double opt-in completes.
- `createdAt` — `timestamp` with timezone, not null, `defaultNow()`.

No soft-delete: unsubscribing (self-service or author-deleted) hard-deletes the row —
matches constitution principle 3 (don't retain reader data beyond what's needed) and this
codebase's existing default (comments only soft-delete because *replies* need the parent to
stay visible; nothing here has that shape).

**`notificationSettings`** — new table, a deliberate singleton (one row, fixed `id = 1`,
fetched via a `getOrCreateSettings()` helper in `lib/notification-settings.ts` rather than a
seed migration, since this codebase has no precedent for data-seeding migrations):
- `id` — `integer`, primary key, default `1`.
- `commentFrequency` — `text`, not null, default `'instant'`. Values `'off' | 'instant' |
  'daily' | 'weekly'` — collapses the spec's separate "subscribe/unsubscribe" and
  "frequency" bullets into one field (`'off'` *is* unsubscribed), since a frequency without
  a subscribed/unsubscribed toggle floating alongside it would just be two sources of truth
  for the same thing.
- `commentDigestDay` — `integer`, nullable, 0–6 (Sunday–Saturday) — only meaningful when
  `commentFrequency = 'weekly'`. `daily` has no day to pick; there's nothing else to
  configure for it beyond the cadence itself, since send time isn't separately
  configurable (§6).
- `lastCommentDigestSentAt` — `timestamp` with timezone, nullable.
- `readerDigestDay` — `integer`, not null, default `1` (Monday).
- `lastReaderDigestSentAt` — `timestamp` with timezone, nullable.

**`subscriptionAttempts`** — new table, mirrors `commentAttempts` exactly (`ip`,
`createdAt`) for the subscribe-form rate limiter in §7.

**`posts`** table — two new columns:
- `skipNotification` — `boolean`, not null, default `false`. Author-facing checkbox on the
  edit form; when set, a publish never triggers reader notifications, per spec §5.
- `notifiedAt` — `timestamp` with timezone, nullable. Not a display field — see §5 for why
  this exists (atomic claim on "have I sent the publish notification for this post yet").

## 3. Auth Boundary — New Public Routes

Two pages must be reachable **without a session**, since the link lives in an email a
family member might open on their phone with no active cookie for this site:
`/subscriptions/confirm` and `/subscriptions/manage`. `proxy.ts` gets a third exemption
branch alongside its existing `/login` one:

```ts
if (
  pathname === "/subscriptions/confirm" ||
  pathname === "/subscriptions/manage"
) {
  return NextResponse.next();
}
```

placed before the session lookup, same position as the `/login` check. The token in the URL
is that page's entire credential — there is no session, by design (spec §3's Non-Goal).

The cron route (`/api/cron/digests`) also needs to bypass the session gate — it's hit by
Vercel's infrastructure, not a browser, and authenticates itself via the `CRON_SECRET`
bearer header instead (§1). Added to the `matcher` config's negative-lookahead alongside the
existing `api/photos/upload` exclusion, the same reason: an internal/infra caller that
carries no session cookie.

Everything else — the `/subscriptions` subscribe form, the admin subscriptions page — stays
behind the normal gate. Subscribing is something an already-authenticated reader does while
browsing the (already password-gated) site; it never needed a new public surface.

## 4. Server Actions — Reader-Facing (`lib/actions/subscriptions.ts`)

- **`subscribe(prevState, formData)`** — any authenticated session. Normalizes the email
  (trim + lowercase), validates format and the frequency value. Looks up by email:
  - No existing row → insert unconfirmed, new token, send a confirmation email (link to
    `/subscriptions/confirm?token=...`).
  - Existing, confirmed row → just update `frequency`; no email sent (this is a returning
    subscriber changing their mind, not a new signup — re-confirming would be friction with
    no security purpose, since they already proved control of the address once).
  - Existing, unconfirmed row → resend the confirmation email (same token, no need to
    rotate it — it hasn't been used yet).
- **`confirmSubscription(token)`** — public. Sets `confirmedAt = now()` if not already set.
  Unknown token → generic "this link isn't valid" message, not an error that could help
  enumerate tokens.
- **`updateSubscriptionByToken(token, frequency)`** — public (the manage page). The token
  alone is sufficient authorization, confirmed or not.
- **`unsubscribeByToken(token)`** — public. Hard-deletes the row.
- **`resendManagementLink(prevState, formData)`** — public, email input only. Looks up by
  normalized email and re-sends the existing link if found — but **always shows the same
  generic "if that address is subscribed, we've sent a link" success message**, hit or
  miss. This isn't just UX politeness: returning a different message for "found" vs "not
  found" would let anyone probe whether a given email is on the list, which is exactly the
  kind of exposure constitution principle 3 (reader privacy) rules out.

**Admin actions**, same file, each opening with `requireAuthor()`:
- `adminListSubscriptions()` — all rows, for the admin table.
- `adminAddSubscription(email, frequency)` — inserted **already confirmed** (skips double
  opt-in — this is the author vouching for an address someone gave them directly, per spec
  §5's "someone who asked in person" scenario).
- `adminUpdateSubscription(id, email, frequency)`.
- `adminDeleteSubscription(id)`.

`lib/actions/notification-settings.ts` (author-only):
- `updateAuthorCommentSettings(frequency, day?)` — `day` only used/stored when
  `frequency = 'weekly'`.
- `updateReaderDigestSchedule(day)`.

## 5. Send-on-Event: Publish and Comment Triggers

**Comment created, `commentFrequency = 'instant'`**: `createComment`
(`lib/actions/comments.ts`) sends the notification synchronously, awaited, right after the
insert — one recipient, no batching concern.

**Post published, immediate-frequency subscribers**: this needs to fire exactly once per
post, the first time it transitions to published — not on every subsequent Save/Publish
click on an already-published post. Both `publishPost` and `saveOrPublishPost`
(`lib/actions/posts.ts`) use `COALESCE(published_at, now())`, which by design doesn't tell
the caller in JS whether *this* call was the one that set it. Rather than add a read-before-
write check (a TOCTOU race between two concurrent stale-tab clicks) or change the existing
`publishedAt` update's shape (risking a behavior change to code that already works), this
plan adds a **separate atomic claim** using the new `notifiedAt` column, run immediately
after the existing publish update, in both call sites:

```ts
const [claimed] = await db
  .update(posts)
  .set({ notifiedAt: new Date() })
  .where(and(
    eq(posts.id, id),
    isNotNull(posts.publishedAt),
    isNull(posts.notifiedAt),
  ))
  .returning({ id: posts.id, skipNotification: posts.skipNotification });
if (claimed && !claimed.skipNotification) {
  await notifyPostPublished(id); // gathers + sends, awaited before any redirect
}
```

Only the caller whose `UPDATE` actually matches a row (i.e., `notifiedAt` was still null)
proceeds to send — a concurrent double-click can't double-send, and a later Save on an
already-notified post is a no-op here regardless of the `publishedAt` COALESCE logic above
it. This is the same shape as 002-replies/plan.md §5a's fix for the comment rate-limit
race (check-and-claim must be one atomic statement, not read-then-write) — applied here
proactively rather than found again by a second incident.

`notifyPostPublished(postId)` loads confirmed, `frequency = 'immediate'` subscribers, sends
via Resend's batch endpoint (§7) in one call — comfortably under its 100-email/call cap at
an expected 10–50 subscribers.

## 6. Digest Scheduling

**One cron job, once a day.** Each configured digest (the reader weekly digest, the
author's daily-or-weekly comment digest) only ever produces one email per cadence, so there
was never a reason to split sending across two dispatch slots — that only made sense if the
send *time* itself needed to be independently choosable, and per §1, Hobby's cron can't
actually honor an arbitrary chosen hour (fixed schedule, ±1h accuracy) regardless of how
many jobs it's split across. Simpler and more honest: one job, checking every configured
digest on every run.

```json
"crons": [
  { "path": "/api/cron/digests", "schedule": "0 12 * * *" }
]
```

(12:00 UTC — chosen to land around 8am US Eastern, where most of this blog's readers are;
lands at 8am during Eastern Daylight Time, 7am during Eastern Standard Time, since Vercel
Cron runs a fixed UTC schedule with no DST awareness. Easy to retune by editing this one
constant and redeploying — nothing in the admin panel controls it, since there's genuinely
nothing to control beyond this one fixed daily check.) This uses one of Hobby's 2 available
cron slots per project, leaving the second free for anything else that comes up later.

`app/api/cron/digests/route.ts`:
1. Verify the `CRON_SECRET` bearer header; 401 if missing/wrong.
2. Run the reader-digest check and the author-comment-digest check independently — either,
   both, or neither can fire on a given invocation depending on what's due.

**`isDigestDue()`** (`lib/digest-schedule.ts`) — the pure cadence-math function, unit
tested per the constitution's explicit call-out of "reminder-cadence math" as needing
automated coverage:

```ts
function isDigestDue(args: {
  configuredDay?: number; // 0-6, only for weekly cadence
  cadence: "daily" | "weekly";
  lastSentAt: Date | null;
  now: Date;
}): boolean
```

Checks day-of-week match (weekly only) and a **minimum-elapsed-time guard** (≥ ~20h since
`lastSentAt` for daily, ≥ ~6 days for weekly) rather than relying on calendar-day/week
equality alone — Vercel's ±1h delivery jitter, or an accidental duplicate invocation, must
not double-send. A null `lastSentAt` is always due (first run).

**Claim-then-send, same atomicity lesson as §5**: the "is it due" check and the
`lastSentAt` stamp happen in one atomic `UPDATE ... WHERE` (guarded on the same
minimum-elapsed condition `isDigestDue` encodes), not a separate read then a separate
write — a retried or overlapping cron invocation must not be able to send the same digest
twice. Only a caller whose `UPDATE` matches a row goes on to gather content and send;
`lastSentAt` advances every time the window is claimed, whether or not there was anything to
send (an empty digest still "counts" as handled for that cadence, per spec §5's "skip
sending... for a period with nothing to report" — skip the *email*, not the bookkeeping).

## 7. Email Content & Delivery

- **`lib/email.ts`** — thin Resend client wrapper. `sendBatch(emails: {to, subject,
  react}[])` for reader-facing sends (one Resend `/emails/batch` call), `sendOne(...)` for
  the single-recipient author comment notification. `from` is
  `"Tim goes to Japan <RESEND_FROM_EMAIL>"` — a display name, not just the bare
  address.
- **`lib/email-excerpt.ts`** — `excerptFromMarkdown(body, maxLength = 200)`: returns the
  post's *first real paragraph* (skipping a leading heading-only block, if the body opens
  with one — e.g. `# Title\n\nActual paragraph`), Markdown syntax stripped (headers,
  emphasis markers, `[text](url)` → `text`, images removed, code backticks), truncated at a
  word boundary with an ellipsis if that paragraph alone still exceeds `maxLength`. Scoped
  to one paragraph rather than the whole flattened body, per review — a notification email
  is meant to tease the post, not summarize the whole thing. Regex-based, no new
  Markdown-parsing dependency. Unit tested (constitution's non-trivial-logic bar, same
  category as `sanitizeCommentInput`).
- **`lib/emails/`** — one React Email component per message type:
  `ConfirmSubscriptionEmail`, `ManagementLinkEmail` (doubles as the "resend my link"
  email), `PostNotificationEmail`, `PostDigestEmail` (list of title/excerpt/link),
  `CommentNotificationEmail`, `CommentDigestEmail`. Every reader-facing template's footer
  includes the management link built from that subscription's token.
  `PostNotificationEmail` (and `PostDigestEmail`'s per-post entries) additionally take an
  optional `photoUrl` — the post's representative (lowest-position) photo, the same one
  `lib/posts.ts`'s `getRepresentativePhotosByPost` already surfaces as its thumbnail
  elsewhere; renders as a hero image when the post has one, omitted entirely when it
  doesn't.
- **`List-Unsubscribe`**: set on every reader-facing (subscription) email via Resend's
  custom-headers option — `List-Unsubscribe: <{manageLink}>` plus
  `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058), pointing at the same
  per-subscriber management link. Scoped to reader subscription emails only — the author's
  own single-recipient comment alerts aren't a "list" in the sense this header is for, and
  the author already has the admin panel to change their own settings.
- **Copy and layout are drafted collaboratively, not decided here.** This plan fixes each
  template's *inputs* (title/excerpt/link, comment body/link, etc.) and where the
  management link/unsubscribe header go — not the wording or visual design. When Phase 3
  (tasks.md) is built, each template gets drafted and a rendered preview shared for review
  before it's wired into any send path.

## 8. Abuse & Bounce Handling

- **Honeypot**: `subscribe`'s form includes a hidden field (visually hidden via CSS, not
  `display:none`/`type=hidden` which some bots skip) that must arrive empty; a filled value
  short-circuits to the same success state without inserting anything or sending mail —
  standard honeypot shape, no new dependency.
- **Rate limit**: `subscribe` checks `subscriptionAttempts` the same way `createComment`
  checks `commentAttempts` (002-replies/plan.md §5a) — same IP-extraction helper, same
  prune-on-write discipline. Threshold can be tighter than comments' (8/5min) since
  subscribing is a rare, deliberate action, not a back-and-forth conversation — a lower
  starting point (e.g. 3/5min) is fine to reconsider during build if it turns out too tight.
- **Bounce handling**: `app/api/webhooks/resend/route.ts`. Resend delivers webhooks
  Svix-signed (`svix-id`/`svix-timestamp`/`svix-signature` headers) — verified via the
  `svix` package's `Webhook(secret).verify(rawBody, headers)`, using the raw request-body
  string (`request.text()`, never a re-serialized/parsed one, since the signature is
  computed over the exact bytes sent). The secret is a new env var,
  `RESEND_WEBHOOK_SECRET`, generated when the webhook endpoint is registered in Resend's
  dashboard (a remote step, added to Phase 0). On a verified `email.bounced` event where
  `data.bounce.type === "Permanent"` (hard bounce, per Resend's own bounce-type taxonomy —
  `"Transient"`/`"Undetermined"` are left alone since those can still succeed later), for
  each address in `data.to` matching a `subscriptions` row, deletes that row — same "don't
  retain what's no longer reachable" reasoning as the rest of §2's hard-delete choice.
  Exempted from proxy.ts's session gate the same way `api/cron/digests` is (Resend's own
  infrastructure calls this, not a browser).

## 9. UI

- **`/subscriptions`** (authenticated) — subscribe form: email + frequency. Linked from
  `SiteNav`'s `useNavItems` (a new item, visible to both roles — unlike `/admin`, which is
  author-only).
- **`/subscriptions/confirm`** (public) — reads `?token=`, calls `confirmSubscription`,
  shows the result.
- **`/subscriptions/manage`** (public) — reads `?token=`, shows current frequency with a
  form to change it or unsubscribe; includes the "lost your link? resend" mini-form
  (`resendManagementLink`) inline rather than as a separate route.
- **`app/(authenticated)/admin/subscriptions/page.tsx`** (author-only) — this is the first
  admin sub-page this codebase has (today's `/admin` is a single unified page); linked via a
  button from the existing `/admin` page, next to `NewPostButton`, rather than a new
  top-level nav entry — keeps `SiteNav` at one "Admin" link, consistent with how Photos
  already lives *inside* the post editor rather than as its own nav destination. Holds: the
  subscriptions table (email, frequency, confirmed?) with add/edit/delete forms, and the
  notification-settings panel (author comment frequency + day-when-weekly, reader digest
  day) — grouped together since both are "notifications administration," avoiding a second
  new admin destination for what's really one concern.

## 10. Testing

Per constitution principle 5:

- **Unit (Vitest)**: `isDigestDue()` (§6 — the highest-value target here, explicitly the
  kind of cadence math the constitution calls out), `excerptFromMarkdown()` (§7), token
  generation format/uniqueness-shape, email normalization (trim/lowercase).
- **E2E (Playwright)**: the confirm/manage token flow (public routes bypassing the session
  gate is a security-relevant path, same category as the password gate itself), and
  concurrent Publish clicks on the same draft. Unlike 002-replies §5a's comment rate
  limiter, the publish-notification claim is a single-row conditional `UPDATE ... WHERE
  notified_at IS NULL`, which Postgres already serializes via ordinary row-level locking —
  there's no subquery-COUNT-shaped race to catch here, so this test covers "doesn't crash
  under concurrent clicks, `notifiedAt` ends up set" rather than an exact send-count, which
  isn't observable black-box without dedicated instrumentation. No explicit Resend mock is
  needed for either: the E2E test server (`playwright.config.ts`) has no real Resend
  credentials by design, so every send path already exercises its real graceful-failure
  branch — no test depends on a real send succeeding or a real inbox.
- **Manual**: the full subscribe → confirm → receive a post notification → manage/change
  frequency → unsubscribe loop; admin add/edit/delete; author comment notification at each
  frequency setting; bounce webhook against a Resend-provided test event.

## 11. Open Questions

- None currently. `RESEND_FROM_EMAIL`/domain verification is done (§1). The cron hour (§6)
  is set to 12:00 UTC (~8am US Eastern) — resolved, not placeholder, though still a plain
  constant to retune if the reader mix shifts.
