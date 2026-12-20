# Spec: Test Emails to a Subscriber

## 1. Overview
Now and then one subscriber doesn't get the email for a new post while
everyone else does. All new-post emails go out in one request to the email
provider, so a lone miss almost always happens after the email has left the
site: the provider skipped the address, or the subscriber's mail service
filtered it. Right now the only way to find out which is to dig through the
provider's dashboard.

This adds a "Send test email" action to each subscriber on the admin
Subscriptions page. It sends that one person the real new-post email for the
latest post and shows, right in their row, what the provider reports
happened to it. Builds on [003-subscriptions](../003-subscriptions/spec.md).

## 2. Goals
- The author can re-send the real new-post email to one subscriber in a
  couple of taps.
- The author can see whether that email was delivered, bounced or skipped
  without leaving the site.
- The subscriber rows get no wider; a delete stays hard to hit by accident.

## 3. Non-Goals
- A history of past sends or delivery events. The provider's dashboard
  remains the record.
- Live tracking. Status is checked when asked, not pushed.
- Re-sending a specific older post, or a weekly digest.
- Handling spam complaints or soft bounces differently from today.

## 4. User Scenarios
- As the author, a friend tells me she never got my last post. I open
  Subscriptions, tap ⋯ on her row, then "Send test email". A moment later
  her row says "Test email: Delivered", so I ask her to check her spam
  folder.
- As the author, I do the same and her row says "Suppressed". I know the
  provider is skipping her address and fix it in their dashboard.
- As the author, the row says "Sent" because the email is still on its way.
  I tap "Check again" a little later and it says "Delivered".
- As the author, someone asked to subscribe in person but hasn't clicked the
  confirmation link yet. I can still send them a test to check the address
  works.

## 5. Functional Requirements
<!-- the action -->
The system must
- replace each subscriber row's Delete link with a ⋯ menu holding "Send
  test email" and "Delete"
- close the menu once an item in it is chosen
- show the whole menu even on the last row (not cut off by the list's edges)
- allow a test email to confirmed and unconfirmed subscribers alike
- disable "Send test email" with a short reason when nothing has been
  published yet

<!-- the email -->
The system must
- send the same new-post email a subscriber would get for the most recently
  published post or gallery: same template, same headers, same management
  link for that subscriber
- prefix the subject with "[Test]" so the subscriber can tell it apart
- send only to that one subscriber, regardless of their frequency setting
  or the post's skip-notifications setting
- not change the post, the subscription, or which posts count as already
  notified

<!-- the status -->
The system must
- after a send, show one short line under that row: "Test email:" followed
  by the provider's latest status for that email (for example Sending,
  Sent, Delivered, Delayed, Bounced, Suppressed, Failed)
- show the error in that line if the send itself fails
- offer "Check again" on that line to re-read the status
- keep the status only on the open page; reloading clears it

## 6. Non-Functional Requirements
See [constitution.md](../constitution.md). No new tables, migrations,
routes or dependencies, and no extra cost: one email per test and one
status read per check, well inside the provider's free tier. Both new
Server Actions re-check the author session themselves. The status line
never shows the email's content, only its status.

## 7. Key Entities
No new stored data. A test send returns the provider's email ID, which the
open page keeps so "Check again" can ask the provider for that email's
latest status.

## 8. Success Criteria
- Sending a test to a subscriber puts exactly one email, subject starting
  "[Test]", in that subscriber's inbox and nobody else's.
- The row shows the provider's status, and "Check again" updates it.
- The ⋯ menu opens fully on the last row and closes after a choice.
- The rows are no wider than before on desktop and phone.
