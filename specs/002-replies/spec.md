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

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->


## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->


## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->


## 9. Open Questions
<!-- Anything genuinely undecided. -->
