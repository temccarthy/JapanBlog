# Spec: Subscriptions & Notifications

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
Adds notification mechanisms so readers can be alerted to new posts without checking the
site manually, and so the author is alerted to new comments. Builds on
[001-japan-blog-mvp](../001-japan-blog-mvp/spec.md) and [002-replies](../002-replies/spec.md).

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- Readers can be notified when a new post is published, choosing immediate or weekly digest.
- The author is notified when a reader comments on a post, choosing instant, daily, or
  weekly notifications.

## 3. Non-Goals
<!-- Explicitly out of scope for this increment. -->
- SMS/push notifications (see 001 Non-Goals — still uncommitted).
- Individual reader accounts/logins (see 001 Non-Goals). Subscription management uses a
  per-subscriber token (magic link), not a password or session.
- Hand-authored digest emails. The author never writes digest content; it's compiled
  automatically from posts published since the last digest send.

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As a reader, I subscribe an email address to be notified of new posts.
- As a reader, I choose to receive either an email per post or a weekly digest.
- As a reader, I follow a link in any subscription email to change my preferences or
  unsubscribe, without creating an account or logging in.
- As a reader, I confirm my email address before I start receiving notifications, so no one
  can subscribe an address that isn't theirs.
- As the author, I want to know when someone comments on one of my posts, so I can respond.
- As the author, I choose how often I'm notified of comments: instantly, in a daily digest,
  or in a weekly digest.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- reader subscriptions -->
The system must
- allow readers to subscribe an email address to receive notification of posts
- require confirmation of a subscribed email (double opt-in) before sending any
  notifications to it
- allow readers to specify if they'd like an email for every post or a weekly digest
- generate a unique, unguessable management token per subscription, used as the sole
  credential for that subscriber's self-service page — no password or login
- include a management link (built from the token) in the footer of every notification and
  confirmation email, allowing the reader to change frequency or unsubscribe with no
  additional authentication
- let a reader who lost their management link request it be re-sent, only to the email
  address already on file
- include a `List-Unsubscribe` header (pointing at the subscriber's management link) on
  every notification email, so mail clients can offer their own one-click unsubscribe
- auto-unsubscribe an address the sending provider reports as hard-bouncing
- guard the public subscribe form against abuse (e.g. a honeypot field and/or a light
  rate-limit), so it can't be used to spam a stranger's inbox with confirmation emails
- allow the author to view all subscribed emails and each one's frequency setting and
  confirmation status
- allow the author to manually add a subscribed email on a reader's behalf (e.g. someone
  who asked in person), including setting its frequency
- allow the author to edit a subscribed email address or its frequency setting on a
  reader's behalf
- allow the author to delete (unsubscribe) a subscribed email on a reader's behalf

<!-- notification content -->
The system must
- send an immediate per-post email automatically when a post is published, generated from
  that post's title, excerpt, and link — no manual authoring step
- compile weekly digest emails automatically from posts published since the previous digest
  send, listing each post's title, excerpt, and link — no manual authoring step
- skip sending a digest for a week in which no posts were published
- allow the author to mark an individual post to skip reader notifications entirely (e.g.
  a minor edit or a placeholder), while still appearing on the site normally
- allow the author to set the day and an approximate time-of-day (morning/afternoon/evening)
  the weekly reader digest sends, from the admin panel — see §6 for why this is approximate,
  not an exact hour

<!-- author subscriptions -->
The system must
- allow the author to subscribe their email to comments on posts
- allow the author to unsubscribe their email from comments
- allow the author to choose a comment notification frequency: instant, daily digest, or
  weekly digest
- send an instant email with the contents of a comment, when instant is selected
- compile a daily or weekly digest of comments received since the previous send, when that
  frequency is selected, generated automatically — no manual authoring step
- allow the author to set an approximate time-of-day (morning/afternoon/evening), and for
  weekly the day, their own comment digest sends, from the admin panel — see §6
- include a link to each comment (or, in a digest, to each comment individually) for direct
  access
- skip sending a comment digest for a period in which no comments were received

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
- Email sending goes through Resend (free tier: 3,000/month, 100/day), well above expected
  volume at 10-50 subscribers. Chosen for its Vercel integration and React Email templates,
  keeping with the constitution's low-cost and solo-maintenance guardrails.
- Digests send via a once-daily Vercel Cron job (Hobby-plan limit: at most once/day per job,
  accurate to within about an hour, schedule fixed in code). Because of that, the admin
  panel's digest-time controls are approximate (a day, plus a morning/afternoon/evening
  bucket) rather than an exact hour — a precise, live-configurable hour would need cron to
  run more often than daily, which requires upgrading off the Hobby plan. Staying on Hobby
  was chosen to keep with the constitution's low-cost guardrail.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Subscription** — email address, frequency preference (immediate/weekly), management
  token (random, unguessable, sole credential for the self-service page), confirmed-at
  timestamp (null until double opt-in completes), created-at.
- **Author comment notification preference** — frequency (instant/daily/weekly), stored
  against the author (no email/token needed — the author already has an authenticated
  session), plus a last-sent timestamp so digests know which comments are new.
- **Digest schedule settings** — author-configurable day + approximate time-of-day for the
  weekly reader digest, and day (if weekly) + approximate time-of-day for the author's own
  comment digest (if daily/weekly is chosen). See §6 for why time-of-day is approximate.


## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->


## 9. Open Questions
<!-- Anything genuinely undecided. -->
