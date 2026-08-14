# Spec: Replies (Comments)

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
Adds the ability for readers to leave comments on posts, restoring the "reach back out to me" side of the site's purpose (see [001-japan-blog-mvp](../001-japan-blog-mvp/spec.md) for full project context). Builds on v1. Threaded/nested replies are explicitly deferred to 005-threading — this increment is flat comments only, one list per post.

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- Readers can easily reply/respond to a post via comments.

## 3. Non-Goals
<!-- Explicitly out of scope for this increment. -->
- Threaded/nested replies (deferred to 005-threading).
- Attributing comments to a reader account (see 001 Non-Goals — individual reader accounts are deferred/uncommitted).
  - Note for Plan phase: even though comments are name-only (no accounts) in this increment, consider a data model for comments that could later attach an optional account reference, so that when/if reader accounts are added, new comments can be attributed without needing to redesign the comment schema (existing anonymous comments would simply remain unattributed).

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As a reader, I read a post and leave a comment on it.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- Comments -->
The system must
- allow the reader to publish a comment on a post
- not allow the reader to edit comments after posting
- require the reader to specify their name when creating a comment
- sanitize user input coming from a reader on comments
- allow the author to delete comments
- visibly distinguish a comment posted by the author from one posted by a
  reader (author-status is stamped server-side from the session at post
  time, never trusted from the free-text name field)
- allow the author to see, per post, how many comments it has, without
  opening the post
- limit how many comments a single requester can post in a short window, to
  resist a script flooding the comment form

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md) for cross-cutting principles that
apply to this spec (responsive, low cost, reader privacy, sustainable
maintenance, targeted testing). Two points worth calling out specifically:
- **Reader privacy**: a comment collects only a display name, never an email
  or other contact info — nothing to protect beyond the name and body text
  itself.
- **Targeted testing**: comment sanitization is non-trivial logic per the
  constitution's testing principle, so it gets unit test coverage (consistent
  with how post-body sanitization is already tested); author-delete is a
  simple authorized DB operation and can be verified manually.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Comment** — belongs to one Post; holds a reader-supplied display name,
  sanitized body text, and a created-at timestamp. No edit timestamp (comments
  are immutable after posting) and no reader account reference in this
  increment, though the schema should leave room for one later (see Non-Goals).

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- A reader can post a comment on a post in under 15 seconds (name + body +
  submit).
- Comments appear on the post immediately after submission, in the order
  posted, without a page reload feeling necessary.
- Script tags or other HTML submitted in a comment body never render as
  markup — only as inert text.
- The author can delete any comment from the post view in 1-2 clicks, and it
  disappears for all readers immediately.

## 9. Open Questions
<!-- Anything genuinely undecided. -->
