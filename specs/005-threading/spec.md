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

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->


## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->


## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->


## 9. Open Questions
<!-- Anything genuinely undecided. -->
