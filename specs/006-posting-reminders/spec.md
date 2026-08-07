# Spec: Posting Reminders

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
Reminds the author to post if they've gone quiet for a while, so a busy stretch of travel doesn't turn into months of silence. Unlike [003-subscriptions](../003-subscriptions/spec.md) (which notifies others in response to an event), this is a check for the *absence* of an event — no post published within a configurable number of days — aimed at the author themselves.

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- The author is reminded to post if they haven't published anything within a configurable number of days.
- The author can subscribe or unsubscribe from these reminders.
- The author can configure whether reminders repeat, at what interval, and for how long before stopping.

## 3. Non-Goals
<!-- Explicitly out of scope for this increment. -->


## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As the author, I set a threshold (e.g. 7 days) so that if I haven't published a post within that many days, I get reminded.
- As the author, I subscribe to posting reminders.
- As the author, I unsubscribe from posting reminders.
- As the author, I configure reminders to repeat every N days after the initial threshold, capped at a maximum number of repeats/days, so I'm not nagged forever if I stay quiet for a long stretch.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

The system must
- allow the author to configure how many days of inactivity should trigger a reminder
- send the author a reminder once the configured inactivity threshold is reached since their last published post
- allow the author to subscribe to posting reminders
- allow the author to unsubscribe from posting reminders
- allow the author to configure whether reminders repeat after the initial one
- allow the author to configure the repeat interval, independent of the initial threshold
- allow the author to configure a cap (max repeats or max days) on how long reminders keep repeating
- stop sending reminders once the configured cap is reached, even if the author still hasn't posted

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->


## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->


## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->


## 9. Open Questions
<!-- Anything genuinely undecided. -->

