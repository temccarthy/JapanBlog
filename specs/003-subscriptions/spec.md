# Spec: Subscriptions & Notifications

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
Adds notification mechanisms so readers can be alerted to new posts without checking the site manually, and so the author is alerted to new comments. Builds on [001-japan-blog-mvp](../001-japan-blog-mvp/spec.md) and [002-replies](../002-replies/spec.md).

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- Readers can be notified when a new post is published, choosing immediate or weekly digest.
- The author is notified when a reader comments on a post.

## 3. Non-Goals
<!-- Explicitly out of scope for this increment. -->
- SMS/push notifications (see 001 Non-Goals — still uncommitted).
- Individual reader accounts/logins (see 001 Non-Goals).

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As a reader, I subscribe an email address to be notified of new posts.
- As a reader, I choose to receive either an email per post or a weekly digest.
- As a reader, I unsubscribe from notifications.
- As the author, I want to know when someone comments on one of my posts, so I can respond.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- reader subscriptions -->
The system must
- allow readers to subscribe an email address to receive notification of posts
- allow readers to specify if they'd like an email for every post or a weekly digest
- allow readers to unsubscribe
- allow the author to view subscribed emails
- allow the author to edit subscribed emails
- allow the author to delete subscribed emails
- allow the author to manually add subscribed emails

<!-- author subscriptions -->
The system must
- allow the author to subscribe their email to comments on posts
- allow the author to unsubscribe their email from comments
- send an email with the contents of a comment on a post
- include a link to the comment for direct access

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->


## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->


## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->


## 9. Open Questions
<!-- Anything genuinely undecided. -->
