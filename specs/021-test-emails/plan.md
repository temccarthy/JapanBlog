# Plan: Test Emails to a Subscriber

## 1. One email builder
Split `sendPublishNotifications` in `lib/notifications.ts` in two:
`buildPublishEmail(content, recipient, origin)` returns the `{ to, subject,
react, manageUrl }` for one subscriber, and the existing function maps it
over the recipients. The test reuses the builder, so a test can't drift
from the real email's template, subject, management link or headers. A
`test: true` option prefixes the subject with "[Test] ".

`getLatestPublishedContent()` in the same file: the newest row by
`publishedAt` (post or gallery), returning `{ id, kind, title, excerpt,
url }` the same way `notifyPostPublished`/`notifyGalleryPublished` derive
them, or null when nothing is published. Those two functions move onto the
same helper so the derivation lives once.

## 2. Sending
`sendBatch` in `lib/email.ts` returns the IDs Resend gives back (it ignores
them today; existing callers keep ignoring them). The test sends through
`sendBatch` with a single email, not `sendOne`, so it carries the same
List-Unsubscribe headers as a real new-post email.

New `getEmailStatus(id)` in `lib/email.ts`: `emails.get(id)` and return its
`last_event`, throwing on a Resend error like the senders do.

## 3. Server Actions
In `lib/actions/subscriptions.ts`, both behind `requireAuthor()`:

- `adminSendTestEmail(subscriptionId)` loads the subscription (any
  confirmation state) and the latest published content, builds the email
  with `test: true`, sends it, and returns `{ emailId }` or `{ error }`.
  Errors are "Publish something first", "That subscriber no longer exists",
  or the provider's message. No DB writes, no `notifiedAt` claim, no
  revalidation.
- `adminGetTestEmailStatus(emailId)` checks the ID looks like a Resend ID
  (a UUID) before calling out, then returns `{ status }` or `{ error }`. It
  returns only the status, never the email's content or recipients, so an
  arbitrary ID from the client can't be used to read mail.

## 4. Status line
A small pure `describeEmailStatus(lastEvent)` maps Resend's events to the
words in the row: `queued`/`scheduled` → Sending, `sent` → Sent,
`delivered`/`opened`/`clicked` → Delivered, `delivery_delayed` → Delayed,
`bounced` → Bounced, `complained` → Marked as spam, `suppressed` →
Suppressed, `failed`/`canceled` → Failed. Each carries a tone (success,
danger, neutral) for colour.

`SubscriptionRow` holds `{ emailId, status, error, checking }` in local
state. After a send it shows "Sending…", checks once automatically about
three seconds later, then shows the result with "Check again". Nothing is
persisted, so a reload clears it (spec §5).

## 5. Row and menu
`SubscriptionRow` swaps its Delete form for `OverflowMenu` with "Send test
email" and the Delete form's button, both `role="menuitem"`, matching
variant A of the prototype (branch `prototype/test-email`). When nothing is
published, the page passes `canSendTest={false}` and the item renders
disabled with "Publish something first" beneath it.

`OverflowMenu` gains close-on-choose: a click on any `[role=menuitem]`
inside the popover closes it. The close is deferred to after the click, so
a menu item that submits a form (Delete) still submits before the popover
unmounts. Existing uses (post page's Multiple locations, account menu) only
hold links and are unaffected beyond also closing on click.

The admin list's `<ul>` drops `overflow-hidden`, which clips the popover on
the last row. Its rounded corners don't depend on it: rows have no
background of their own.

## 6. Testing
Unit test for `describeEmailStatus` (every Resend event maps somewhere) and
for the "[Test] " subject. No e2e: it's an author-only tool behind the
existing gate, not a security-critical path. Browser check on the E2E
server: menu opens fully on the last row and closes on choose, Delete
still deletes, rows no wider on phone and desktop, and a send there shows
the error line (the E2E environment has no Resend key). The human sends a
real test to their own address on production to confirm delivery and
status.
