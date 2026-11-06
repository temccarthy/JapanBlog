# Plan: Scheduled Posts

Technical plan for [spec.md](spec.md). Builds on the publish path in
`lib/actions/content.ts` and its notification claim
([003-subscriptions/plan.md](../003-subscriptions/plan.md) §5), and on the
daily cron from that same plan (§6). See
[constitution.md](../constitution.md) for the cross-cutting principles this
plan is answerable to.

## 1. The trigger — a one-shot timer, not a poll

Spec §6 asks how close to the chosen time a post should go out and what that
costs. The cost is decided by whether the trigger wakes the database.

- **Vercel Cron can't do it alone.** Hobby allows one run a day, with up to
  59 minutes of drift. That's the existing digest job.
- **Polling Neon is the expensive option.** Neon suspends after about 5
  minutes idle, so each poll keeps the compute awake for about 5 minutes.
  Estimates at 0.25 CU, assuming the project is on the Free plan with its
  100 CU-hours a month:

  | Poll interval | CU-hours a month, with nothing scheduled |
  | ------------- | ---------------------------------------- |
  | 5 minutes     | about 180 (over the limit)               |
  | 15 minutes    | about 60                                 |
  | 30 minutes    | about 30                                 |

  Those hours are on top of real traffic, and a site that runs out of
  compute is down for everyone.

**Decision: Upstash QStash, one delayed message per scheduled time.** When a
draft is scheduled, the site asks QStash to call a protected route just after
that moment. Nothing runs in between, so an idle site never wakes Neon.

- **Precision:** within about a minute, never early (§3 adds a small margin).
- **Cost:** QStash's free tier allows 1,000 messages a day. This feature
  sends a few per scheduled post (§4). Neon wakes briefly when a timer fires,
  which is the same load as one page view.
- **No new dependency.** Publishing a message is a single `fetch`.

Rejected: a 5-minute poll gated by a "next due" value in Edge Config (two new
parts, and Hobby allows only 100 writes a month), and a 30-minute poll of
Neon (simplest, but up to 30 minutes late and costs compute every day).

The timer is only a wake-up call. The database stays the source of truth: the
route publishes whatever is due at the moment it runs, regardless of which
message woke it. So nothing has to be deleted from QStash when a schedule is
moved or cancelled. A stale timer fires, finds nothing due, and exits.

## 2. Schema

```ts
// lib/db/schema.ts — posts, new column
// The moment this draft publishes on its own, or null. Only ever set while
// publishedAt is null; cleared when the item publishes or the schedule is
// cancelled (013-scheduled-posts/plan.md §2).
scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
```

The migration is one additive, nullable column, so existing rows are
untouched. Generate it with `drizzle-kit generate` and apply it to both
databases per the sync rule in CLAUDE.md.

The invariant is that **`scheduledAt` set implies `publishedAt` null**. Every
write that sets `publishedAt` clears `scheduledAt` in the same statement, and
scheduling only matches rows where `publishedAt` is null. There's no CHECK
constraint, in line with `schema.ts`'s existing precedent.

No index. The table holds hundreds of rows and the query runs only when a
timer fires.

**Reader visibility needs no change.** A scheduled item has a null
`publishedAt`, and every reader-facing query already filters on that:
timeline, galleries, map, search, adjacent posts, digests, direct links and
comment submission. This is the main reason the schedule lives in a separate
column rather than a future `publishedAt`, which would have needed a
`<= now()` check at every one of those sites.

## 3. Publishing — `lib/publishing.ts`

**The security trap.** `lib/actions/content.ts` is a `"use server"` file, so
each of its exports is a callable Server Action endpoint. An unauthenticated
publish function exported from there would be reachable by anyone who can
construct the call. The publishing core goes in a new plain module instead:

- `claimNotificationAndSend` and `revalidateContentPaths` move out of
  `content.ts` unchanged, with their comments.
- `publishDueContent()` is new. It has no `requireAuthor()`, because the
  route's secret (§5) is its gate.
- `content.ts` imports the first two, so a Publish click still does exactly
  what it does today.

```ts
// lib/publishing.ts
export async function publishDueContent(): Promise<{ published: number }>
```

```sql
UPDATE posts
SET published_at = scheduled_at, scheduled_at = NULL, updated_at = now()
WHERE scheduled_at <= now() AND published_at IS NULL AND title <> ''
RETURNING id, kind;
```

That single statement satisfies the spec's "at the scheduled time" section.

- **Once only.** Concurrent runs serialize on the row lock, and the loser's
  `WHERE` no longer matches once `scheduled_at` is null. A retried or
  duplicate timer publishes nothing.
- **Never early.** The comparison uses the database's own clock.
- **Dated with the scheduled time**, including a late pickup and a moved-back
  item. `originalPublishedAt` isn't consulted.
- **Missed items** still match on the next run, whenever that is.

Each returned row then goes through `claimNotificationAndSend(id, kind)` and
`revalidateContentPaths(id, kind)`, in a per-item try/catch so one failure
can't strand the rest. That claim already gives "at most once" and "no second
email about an item that already notified them", since `notifiedAt` survives
a move back to drafts. "Skip notification" is honored there too.

A crash between the `UPDATE` and the claim leaves the item published with no
email. Notifications are at-most-once: if the function dies after the
`UPDATE` commits but before `claimNotificationAndSend`, the item is live with
no email, and nothing retries it (the next run's `WHERE` no longer matches).
Accepted per the spec. This matches a Publish click today, where a missed
notification is the accepted failure and a duplicate isn't.

`originalPublishedAt` is deliberately left in place. §6 relies on it, and it
means that if a scheduled item is later moved to drafts and published by
hand, it restores its first date. Scheduling it again dates it afresh.

## 4. Arming the timer — `lib/schedule-timer.ts`

```ts
// lib/schedule-timer.ts
export async function armPublishTimer(at: Date): Promise<void>
export async function rearmUpcomingTimers(): Promise<void>
```

`armPublishTimer` POSTs to QStash's publish endpoint with:

- destination `https://${VERCEL_PROJECT_PRODUCTION_URL}/api/cron/publish-scheduled`
- `Upstash-Not-Before`: the scheduled time in Unix seconds, plus 30 seconds.
  The margin keeps a timer on a slightly fast clock from arriving just before
  `scheduled_at <= now()` turns true, which would leave the item for the
  daily sweep.
- `Upstash-Forward-Authorization`: `Bearer ${SCHEDULED_PUBLISH_SECRET}`

**The 7-day limit.** QStash's free tier caps delays at 7 days. Upstash's docs
state that for `Upstash-Delay` and don't confirm it for `Upstash-Not-Before`,
so the plan assumes it applies to both. The build should test this with a real
message rather than rely on it.

- `armPublishTimer` is called on schedule only when the time is within 6 days.
- `rearmUpcomingTimers` runs in the daily cron and arms every draft scheduled
  within the next 6 days. An item therefore picks up a timer about 5 to 6 days
  out, even if a daily run is missed.

`rearmUpcomingTimers` arms each item in its own try/catch and logs a failure
with `console.error`, so one bad item doesn't strand the rest. If any failed it
throws at the end, and the digests cron route reports `rearm` as `"error"`.

The resulting duplicates are harmless per §1, at a handful of messages per
scheduled post.

**Environments.** Timers are only armed where `VERCEL_ENV === "production"`.
Local dev, E2E and previews skip them with a log line, and tests call the
route directly. In production a missing `QSTASH_TOKEN` throws. It must not
skip quietly, because that would be exactly the silent failure spec §6 rules
out.

## 5. The route — `app/api/cron/publish-scheduled/route.ts`

Same shape as `app/api/cron/digests/route.ts`: a 500 if the secret env var is
missing, a 401 on a wrong bearer header, then `publishDueContent()`.

- **POST**, which is QStash's default method.
- **Takes no input.** It can't be pointed at an item or a time. The most a
  stolen secret could do is publish what is already due, early by nothing.
- **Its own secret**, `SCHEDULED_PUBLISH_SECRET`, not `CRON_SECRET`. The value
  is stored at Upstash as a forwarded header, and that third party has no
  reason to hold the credential that fires the digests.
- **500 on failure**, so QStash retries.
- **`proxy.ts`** gets `api/cron/publish-scheduled` added to its matcher
  exclusions, the same way `api/cron/digests` is exempted, with the route's
  bearer check as the gate.

The daily route `app/api/cron/digests/route.ts` gains two steps, in order,
**before** the digests:

1. `publishDueContent()`, the backstop for any lost timer. Running it first
   means a post that was due before the digest lands in that digest rather
   than falling behind `lastReaderDigestSentAt`.
2. `rearmUpcomingTimers()` (§4).

Both go in their own try/catch and `results` entries, matching the existing
"one failing must not stop the other" rule.

So a lost timer costs at most about a day's delay, and an item is never
dropped. The admin list makes that visible (§8).

## 6. Weekly digest — a fix the feature requires

`runReaderDigestIfDue` selects on `publishedAt > since` and doesn't look at
`notifiedAt`. Today that's safe, because republishing restores the original,
older date. Scheduling changes this: a moved-back item gets a new date, lands
in the window, and weekly subscribers get a second email about it, which spec
§5 forbids.

Filter it out unless the first publish was also inside this window, meaning
weekly subscribers haven't heard about it yet:

```ts
or(isNull(posts.originalPublishedAt), gt(posts.originalPublishedAt, since))
```

This is the reason §3 keeps `originalPublishedAt`.

## 7. Server Actions

`lib/schedule-time.ts` (pure, unit-tested):

```ts
parseScheduledAt(raw: FormDataEntryValue | null, now: Date):
  { ok: true; at: Date } | { ok: false; error: string }
```

It accepts an ISO string and refuses anything unparseable with "Choose a day
and time." or not in the future with "That time has already passed." The
device's time zone never reaches the server, because the browser converts the
picker's value to a moment first (§8).

**`lib/actions/content.ts`:**

- `saveOrPublishContent` gains a third intent, `"schedule"`. As spec §5
  requires, it saves the form first, sharing the existing title and location
  validation, then schedules. `parseScheduledAt` runs before any write, so a
  bad time saves nothing.
- `scheduleContent(kind, id, formData)` is new, for the admin list. It uses
  the draft as last saved and returns `{ error? }`.
- Both share one private helper:

  ```ts
  UPDATE posts SET scheduled_at = $at, updated_at = now()
  WHERE id = $id AND published_at IS NULL AND title <> ''
  ```

  Zero rows means a blank title or an item already published, such as from a
  stale tab, and each gets its own message after re-reading the row. The title
  guard stays in the `WHERE` for the reason given on `publishContent`.
- If arming fails, the helper restores the previous `scheduled_at` (null for a
  first schedule), only while the row is still an unpublished draft, and
  returns "Couldn't schedule this. Your draft is saved, try again." The author
  is at the screen and can retry now, which beats a post that quietly waits
  for the daily sweep. A failed reschedule leaves the earlier time in place:
  its timer is likely still armed, and past the 6-day window the daily sweep
  covers it. The error says the earlier schedule is unchanged.
- `cancelSchedule(kind, id)` is new and sets `scheduled_at = NULL` where
  `published_at IS NULL`. Content is untouched.
- `publishContent` and the publish branch of `saveOrPublishContent` add
  `scheduledAt: null`. Publish-now keeps its existing date rules.

Every one calls `requireAuthor()`. `lib/actions/posts.ts` and `galleries.ts`
get the usual one-line wrappers.

## 8. UI

**`components/ScheduleDialog.tsx`** — one client component for both screens.
The arrow beside Publish opens a native `<dialog>` via `showModal()`.

- A `<dialog>` rather than a popover because the admin list's `<ul>` is
  `overflow-hidden` and the edit page's bar is fixed to the bottom of the
  screen. The top layer escapes both, and it brings Escape handling, focus
  trapping and a touch-sized sheet with no new dependency.
- The input is `<input type="datetime-local">`, which gets the phone's native
  wheel picker. It has `text-base` to avoid the iOS zoom noted in
  `EditPostForm`.
- Beside the "Schedule a Post" heading, the zone's short code in small type
  and parentheses (`(JST)`, `(EST)`), from `Intl.DateTimeFormat` with `timeZoneName: "short"`.
  English only has short names for US zones, so it falls back to the Japanese
  locale's name before accepting an offset like `GMT+9`.
- On change, the local value is converted with `new Date(value).toISOString()`
  into a hidden `scheduledAt` field. This is the one place a local clock time
  becomes a moment, and it has to happen in the browser.
- **No `required` or `min` on the input.** On the edit page the dialog sits
  inside the Save form, and a constraint on a closed dialog's field would block
  Save and autosave. Validation is a JS check on confirm, with the server as
  the authority.
- When already scheduled, the dialog opens on the current time and adds
  "Cancel schedule". Its confirm button reads "Reschedule" rather than
  "Schedule".

**Split button.** Publish stays exactly as it is and always publishes
immediately. A joined arrow button opens the dialog.

**`EditPostForm`:**

- The confirm is a submit button with `name="intent" value="schedule"`, so it
  gets Publish's save-what's-typed behavior for free. `pendingIntent` gains
  `"schedule"`.
- On success, scheduling or rescheduling redirects to the item's own page
  (`publicPath`), as Publish does. For a draft that's the author-only preview;
  readers still get a 404 there (§2). The redirect comes after the timer is
  armed, so on any error the author stays on the form with the message showing.
- Autosave and Save ignore `scheduledAt`, because they submit `intent=save`.
- Cancel uses `formAction`, as "Move to drafts" does.
- `edit/page.tsx` and `EditPostClient` pass `scheduledAt` down.
- The bar shows the time in place of "All changes saved"'s left slot on
  desktop and above the buttons on mobile, so it's never hidden behind
  `hidden sm:inline` the way "Published …" is.

**Preview banner (`posts/[id]/page.tsx`, `galleries/[id]/page.tsx`):** this is
where the author lands after scheduling, so it confirms the schedule. For a
scheduled draft, "Preview — not yet published." gains the `ScheduledLabel`
below, shown to the author only. Its existing Publish button still publishes
now and clears the schedule (§7). Changing the schedule happens from the edit
page or the admin list, as spec §5 says.

**`admin/page.tsx`:** a small client component wraps Publish, the arrow and
the dialog with `useActionState` so errors show inline. It stays gated on a
non-empty title, like Publish, with the server refusing regardless. The
"Draft" line becomes the label below, and row sort order is unchanged.
Scheduling here stays on the list with no redirect, as the row's Publish does.

**`components/ScheduledLabel.tsx`** renders `Scheduled Nov 7, 2026, 6:00 PM
JST`, in the device's zone. `formatDate`'s Japan pinning exists to avoid
hydration mismatches, and this label is deliberately the opposite, since the
server can't know the zone. It uses `useSyncExternalStore` with a server
snapshot of plain "Scheduled", so the first paint is correct and the time
fills in on the client. `suppressHydrationWarning`, used for `formatRelative`,
wouldn't work here because React wouldn't patch the wrong server text.
`formatScheduledTime` joins `lib/format-date.ts`.

**Overdue state.** If `scheduledAt` has passed and the row is still a draft,
the label reads "Scheduled … · going out shortly". This is the visible sign
that a timer was lost. The daily sweep will still publish it, and Publish
remains right there. It isn't a notification, so spec §3's non-goal stands.

## 9. Setup (the human's steps)

1. Create a free Upstash account and copy the QStash token.
2. Generate a secret: `openssl rand -base64 32`.
3. Add `QSTASH_TOKEN` and `SCHEDULED_PUBLISH_SECRET` to Vercel production.
   If the account's QStash region requires it, also add its URL as
   `QSTASH_URL`.
4. Run `npm run db:migrate` **before** this deploys. The admin list's
   `select()` reads the new column, so deploying first would break the page.

`.env.example` documents the new variables. Neither needs routine attention
afterward.

## 10. What deliberately does not change

- `lib/notifications.ts`, `notifiedAt`, and the claim's logic.
- Reader-facing queries and `formatDate` (§2).
- The admin tiles and filters. A scheduled draft counts as a draft.
- `vercel.json`. The new work rides on the existing daily cron.
- No calendar view, no email to the author, no new npm dependency.

## 11. Testing

Per constitution principle 5 (targeted testing):

- **Unit (Vitest)**: `tests/unit/schedule-time.test.ts` against
  `parseScheduledAt`: a future moment, a past one, exactly now, an empty
  value, garbage, and a time-zone-offset string resolving to the right moment.
- **E2E (Playwright)**, because these are security-critical:
  - `POST /api/cron/publish-scheduled` with no secret and with a wrong one
    returns 401 and publishes nothing, added to `access-control.spec.ts`.
  - A scheduled draft is invisible to a reader on the timeline and by direct
    link, added to `post-visibility.spec.ts`, plus the same for a gallery.
  - Two concurrent route calls against one due item publish it once with one
    notification claim, alongside
    `publish-notification-concurrency.spec.ts`.
  - A draft scheduled for the future isn't published by a route call.
- **Migration**: E2E branch first, then production, then compare the
  `drizzle.__drizzle_migrations` row counts.
- **Manual, via `scripts/run-e2e-dev.sh`**, on phone and desktop viewports,
  with the route called by hand since timers don't arm there:
  - schedule from the edit page with unsaved typing, and from an admin row;
  - edit, reschedule, cancel and publish now, from both places;
  - a blank title and a past time each refuse with a message;
  - a moved-back item takes its scheduled date and sends no second email;
  - the same with a weekly digest, confirming §6;
  - the picker by touch, and the label with the browser's zone overridden.
- **Production, once after setup**: schedule a throwaway draft with "skip
  notification" on for about 5 minutes out and watch it publish. This is the
  only check that exercises real QStash, so it also has to confirm a
  `Upstash-Not-Before` near 6 days out is accepted (§4). Delete the draft
  afterward.
