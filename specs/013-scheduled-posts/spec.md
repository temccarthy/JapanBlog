# Spec: Scheduled Posts

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
Lets the author finish a post or gallery now and choose the day and time it publishes. Until now, publishing has only happened at the moment the Publish button is clicked ([001-japan-blog-mvp](../001-japan-blog-mvp/spec.md)), so something written late at night or ahead of a busy week has to wait for the author to come back and click. A scheduled post goes out as though the author had clicked Publish at the chosen moment, emails and all.

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- The author can schedule a draft from the Publish button, on the edit page or in the admin list, by choosing a day and time.
- When that time arrives, the draft publishes just as a Publish click would, with no further action from the author.
- The admin list shows which drafts are scheduled and when.
- The author can change their mind at any point before it publishes.

## 3. Non-Goals
<!-- Explicitly out of scope for this increment. -->
- Recurring schedules.
- A calendar view of what's scheduled.
- Scheduling an unpublish, or scheduling edits to an already-published post.
- Telling the author by email or notification that a scheduled post has gone out. It shows as published in the admin list like anything else.
- Scheduling subscriber emails separately from the post. Emails follow the existing rules, including the "skip notification" checkbox.
- A separate "Scheduled" tile or filter in the admin list. A scheduled draft is still a draft.
- Changing how dates are shown to readers. They stay in Japan time everywhere.

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As the author, I finish a post on the edit page, open the arrow beside Publish, pick Saturday at 6pm, and confirm. What I typed is saved and the post is scheduled.
- As the author, I see a finished draft in the admin list and schedule it from its row without opening it.
- As the author, I glance at the admin list and see the day and time each scheduled draft will go out.
- As the author, I spot a typo in a scheduled post and fix it, and the fix is what readers get.
- As the author, my plans change, so I move a scheduled post to another time, cancel the schedule, or just publish it now.
- As a subscriber, I get the same email for a scheduled post as I would for one published by hand.
- As a reader, I never see a post before its time.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- scheduling -->
The system must
- add a dropdown arrow to the Publish button on drafts, on both the edit page and the admin list rows, for posts and galleries alike, opening a day and time picker
- use the time zone of the author's device in the picker, and say which zone that is
- save what's currently in the edit form when scheduling from the edit page, the same way Publish does; scheduling from the admin list uses the draft as last saved
- refuse a schedule for a draft with no title, or for a time that isn't in the future, with a message saying why
- keep the Publish button itself publishing immediately, so that scheduling is always a deliberate choice made through the arrow

<!-- while scheduled -->
The system must
- show a scheduled draft's day and time in the admin list in place of the plain "Draft" label, in the device's time zone
- show the same on the draft's edit page
- keep a scheduled item an ordinary editable draft, so that whatever has been saved by the scheduled time is what publishes
- let the author reschedule, cancel the schedule, or publish immediately, from either place
- treat a cancelled schedule as a plain draft again, with its content untouched
- treat a scheduled item as a draft everywhere a reader could reach it: timeline, galleries, map, search, older/newer links, digests, and direct links

<!-- at the scheduled time -->
The system must
- publish the item with the same effects as a Publish click at that moment, including subscriber emails and honoring "skip notification"
- date the item with its scheduled time, including an item that was published before and moved back to drafts; choosing a time is deliberate, so here it wins over restoring the original date
- not email subscribers a second time about an item that already notified them
- publish each item once and send its notifications at most once, however many times the publishing step runs
- publish a missed item at the next opportunity, still dated with its scheduled time, rather than dropping it

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md) for the cross-cutting principles that apply. Three are load-bearing here:

- **Low ongoing cost.** The site's one background job runs once a day on the free plan, which can't hit a chosen time on its own. Whatever triggers publishing more often than that must not add a paid service or push the database past its free tier.
- **Sustainable for solo maintenance.** A scheduled post that silently fails to go out while the author is traveling is the worst outcome here. Any new moving part must need no routine attention once it's set up.
- **Responsive on mobile and desktop.** The picker will often be used on a phone and must work well by touch.

Anything able to trigger publishing must be as protected as the Publish button and the digest job already are: a request without the right credentials publishes nothing.

A scheduled post needs to go out close to its chosen time, never before it. It doesn't need to be exact to the minute; the plan should propose how close and check what that costs.

One known wrinkle: the picker uses the device's time zone while readers see Japan time, so a post scheduled from abroad can show readers a different calendar date from the one the author picked. That's accepted.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Scheduled time** — a single moment held on a draft post or gallery, or absent. It's a moment rather than a local clock time, so it means the same thing wherever it's displayed. Cleared when the item publishes or the schedule is cancelled.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- A draft scheduled from the edit page or the admin list publishes on its own at about the chosen time, with subscriber emails going out as usual.
- The admin list shows the scheduled day and time for each scheduled draft.
- A scheduled draft can be edited, rescheduled, cancelled, or published early, and each does what the author expects.
- A reader can't find a scheduled post anywhere before its time.
- A scheduled post doesn't publish twice or email subscribers twice.
