# Spec: Threading

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
Upgrades comments (see [002-replies](../002-replies/spec.md)) to support threaded/nested replies, so a reader can reply directly to a specific comment rather than only to the post as a whole.

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- Readers can reply to a specific comment, not just the post as a whole.

## 3. Non-Goals
<!-- Explicitly out of scope for this increment. -->


## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As a reader, I reply to another reader's comment, and my reply appears nested under theirs.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

The system must
- allow the reader to publish a reply to a comment in a thread
- not allow the reader to edit thread replies after posting
- require the reader to specify their name when creating a thread reply
- sanitize user input coming from a reader on thread replies
- when a comment with replies is deleted, keep the replies visible and show the deleted parent as "[deleted]" rather than removing the whole thread
- allow a reader to collapse a comment, hiding its body and (if present) its replies behind a summary showing the reply count; and to expand it again

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md) for cross-cutting principles that
apply to this spec (responsive, low cost, reader privacy, sustainable
maintenance, targeted testing). One point specific to this spec:
- **Sustainable for solo maintenance**: nesting is capped at one level
  (reply to a top-level comment; a reply itself can't be replied to —
  attempting to reply to a reply attaches the new comment to that reply's
  top-level parent instead, flattening it). This keeps rendering,
  indentation, and the delete/"[deleted]" logic in §5 bounded and simple —
  no recursive tree UI, no unbounded-depth edge cases — while still
  delivering the goal ("reply to a specific comment, not just the post").
- **Targeted testing**: the reply-to-a-reply flattening rule and the
  delete-with-replies "[deleted]" behavior are both non-trivial logic per
  the constitution's testing principle, so both get unit test coverage.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Comment** (extends the entity from 002-replies) — gains a `parentId`
  (references another Comment; null for a top-level comment, set for a
  reply) and a `deletedAt` timestamp (null unless the comment was deleted
  while it still had replies — see §5's "[deleted]" requirement). A reply's
  own `parentId` always points at a top-level comment, never at another
  reply, per the one-level-nesting decision above.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- A reader can reply to any comment in under 15 seconds (matches 002's
  comment-posting benchmark), and the reply appears nested under the
  comment it replied to, not mixed into the flat top-level list.
- Deleting a comment that has replies never removes those replies — they
  stay visible, with the deleted comment's own slot showing "[deleted]"
  instead of its name and text.
- Deleting a comment with no replies removes it entirely, same as 002's
  existing (non-threaded) delete behavior — no leftover "[deleted]" stub
  for comments nobody ever replied to.

## 9. Open Questions
<!-- Anything genuinely undecided. -->
