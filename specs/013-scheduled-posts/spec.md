# Spec: Scheduled Posts

Version: 1.0

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
Lets the author finish a draft now and choose the day and time it publishes. Publishing today only happens at the moment the Publish button is clicked ([001-japan-blog-mvp](../001-japan-blog-mvp/spec.md)), so a post written at night or ahead of a trip has to wait for the author to come back and click. A scheduled post goes out as though the author had clicked Publish at the chosen moment.

After this ships, the author can now write a post today and have it publish on its own at a day and time they chose.

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- The author can schedule a post or gallery from the Publish button, on the edit page and in the admin list.
- When the chosen time arrives, the item publishes exactly as a Publish click at that moment would, including subscriber emails.
- The admin list shows which drafts are scheduled and when.
- The author can change their mind: reschedule, cancel, or publish right away.
- Readers cannot see a scheduled item, or any sign of it, before its time.

## 3. Non-Goals
<!-- Explicitly out of scope for this increment. -->
- Recurring schedules.
- A calendar view of scheduled posts.
- Scheduling an unpublish, or scheduling edits to an already-published post.
- Telling the author by email or notification that a scheduled post has gone out.
- Scheduling subscriber emails separately from the post. Emails follow the existing rules, including the "skip notification" checkbox.
- Changing how dates are shown to readers. They stay in Japan time everywhere.
- A separate "Scheduled" status tile or filter in the admin list. Scheduled items count as drafts.

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- US1. As the author, I finish a post on the edit page, open the arrow beside Publish, pick Saturday at 6pm, and confirm. What I typed is saved and the post is scheduled.
- US2. As the author, I see a finished draft in the admin list and schedule it from its row without opening it.
- US3. As the author, I look at the admin list and see each scheduled draft's day and time.
- US4. As the author, I fix a typo in a scheduled post, and the fix is what readers get when it publishes.
- US5. As the author, my plans change, so I move a scheduled post to another time, cancel the schedule, or publish it right now.
- US6. As a subscriber, I get the same email for a scheduled post that I would get for one published by hand.
- US7. As a reader, I never see a post before its scheduled time.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- scheduling -->
- FR1 (US1, US2). The Publish button on a draft must offer a dropdown arrow that opens a day and time picker. This applies on the edit page and on admin list rows, for posts and galleries.
- FR2 (US1, US2). The picker must use the time zone of the author's device and name that zone.
- FR3 (US1). Scheduling from the edit page must save the form's current content first, the same way Publish does.
- FR4 (US2). Scheduling from the admin list must schedule the draft as last saved.
- FR5 (US1, US2). A schedule must be refused if the draft has no title or the chosen time is not in the future.
- FR6 (US1, US2). The Publish button itself must keep publishing immediately. Scheduling must take a deliberate choice through the dropdown.

<!-- while scheduled -->
- FR7 (US3). The admin list must show a scheduled draft's day and time in the author's device time zone, in place of the plain "Draft" label.
- FR8 (US3). The edit page of a scheduled draft must show the day and time it is scheduled for.
- FR9 (US4). A scheduled item must remain an editable draft. Saved edits must be what publishes.
- FR10 (US5). The author must be able to reschedule, cancel the schedule, or publish immediately, from both the edit page and the admin list row.
- FR11 (US5). Publishing immediately or cancelling must clear the schedule. Cancelling must leave an ordinary draft with its content intact.
- FR12 (US5). Deleting a scheduled item must also cancel its publication.

<!-- at the scheduled time -->
- FR13 (US1, US6). When the scheduled time arrives, the item must publish with the same effects as a Publish click at that moment, including sending subscriber emails and honoring "skip notification".
- FR14 (US6). The scheduled time must be the item's published date, including for an item that was published before and moved back to drafts.
- FR15 (US6). An item that already notified subscribers must not notify them again when a schedule publishes it.
- FR16 (US6). A scheduled item must publish exactly once and send its notifications at most once.
- FR17 (US1). If the site was unable to publish at the scheduled time, it must publish the item at the next opportunity, dated with the scheduled time, rather than dropping it.
- FR18 (US3). After a scheduled item publishes, the admin list must show it as published like any other item.

<!-- reader visibility -->
- FR19 (US7). Until it publishes, a scheduled item must be treated like any other draft everywhere readers can reach: timeline, galleries, map, search, adjacent-post links, digests, and direct links.

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md) for the cross-cutting principles that apply. These are load-bearing here:

- NFR1, Timing. An item must publish no earlier than its scheduled time, and no later than the tolerance settled in Open Question 1.
- NFR2, Low ongoing cost. The feature must add no paid service and must keep the site within its existing free tiers.
- NFR3, Security. Anything that can trigger publication must be author-only or authenticated, the same as the existing publish actions and the digest job. Triggering it without credentials must publish nothing.
- NFR4, Responsive. The dropdown and picker must be usable by touch and mouse at 375 px and 1280 px wide.
- NFR5, Solo maintenance. Any new moving part must need no routine attention after initial setup.
- Privacy: not applicable. No reader data is collected or changed.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Scheduled time** — a single moment in time held on a draft post or gallery, or absent. It is stored as a moment rather than a local time, so it means the same thing wherever it is displayed. A draft holding one is a "scheduled draft". It is cleared when the item publishes or the schedule is cancelled.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
Acceptance criteria, in EARS form. Each is tagged with how it is checked.

- AC1 (FR1) [manual]. When the author opens the arrow beside Publish on a draft's edit page or admin row, the site shall show a day and time picker.
- AC2 (FR2) [test]. When the author picks a local time on a device in any time zone, the site shall store the moment that local time represents in that zone.
- AC3 (FR2) [manual]. While the picker is open, the picker shall display the name of the device's time zone.
- AC4 (FR3) [test]. When the author schedules from the edit page with unsaved changes, the site shall save those changes with the schedule.
- AC5 (FR4) [test]. When the author schedules from an admin row, the site shall schedule the draft's last saved content.
- AC6 (FR5) [test]. If the draft has no title, then the site shall refuse the schedule and show a message saying a title is required.
- AC7 (FR5) [test]. If the chosen time is not in the future, then the site shall refuse the schedule and show a message saying so.
- AC8 (FR6) [test]. When the author clicks Publish without using the dropdown, the site shall publish the item immediately.
- AC9 (FR7) [test]. While a draft is scheduled, the admin list shall show its scheduled day and time in the device's time zone instead of "Draft".
- AC10 (FR8) [manual]. While a draft is scheduled, its edit page shall show its scheduled day and time.
- AC11 (FR9) [test]. When the author saves an edit to a scheduled draft, the site shall publish the edited content at the scheduled time.
- AC12 (FR10) [test]. When the author picks a new time for a scheduled draft, the site shall publish it at the new time and not at the old time.
- AC13 (FR11) [test]. When the author cancels a schedule, the site shall keep the item as an unscheduled draft with its content unchanged.
- AC14 (FR11) [test]. When the author publishes a scheduled draft immediately, the site shall clear its schedule and date it with the current time, or with its original date if it was published before.
- AC15 (FR12) [test]. If a scheduled item is deleted, then the site shall publish nothing and send no email for it.
- AC16 (FR13) [test]. When the scheduled time arrives, the site shall make the item visible to readers.
- AC17 (FR13) [test]. When a scheduled item publishes, the site shall send subscribers the same email a Publish click would send.
- AC18 (FR13) [test]. Where "skip notification" is set on the item, the site shall send no email when it publishes.
- AC19 (FR14) [test]. When a scheduled item publishes, the site shall set its published date to the scheduled time, including for an item that was published before.
- AC20 (FR15) [test]. If an item has already notified subscribers, then the site shall not notify them again when a schedule publishes it.
- AC21 (FR16) [test]. If two publication runs process the same scheduled item at once, then the site shall publish it once and send one set of emails.
- AC22 (FR17) [test]. If the scheduled time passes without publication, then the site shall publish the item at the next opportunity with the scheduled time as its date.
- AC23 (FR18) [test]. When a scheduled item has published, the admin list shall show it as "Published" with its date.
- AC24 (FR19) [test]. While an item is scheduled, each reader-facing page and digest shall exclude it, and its direct link shall show a reader the same result as a draft's.
- AC25 (NFR1) [test]. When an item is due, the site shall publish it no earlier than its scheduled time and no later than the tolerance from Open Question 1.
- AC26 (NFR2) [manual]. When the feature is deployed, the project shall have no new paid service and shall remain within its free tiers.
- AC27 (NFR3) [test]. If a publication trigger arrives without valid credentials, then the site shall publish nothing.
- AC28 (NFR4) [manual]. While the viewport is 375 px or 1280 px wide, the picker shall be fully usable by touch and by mouse.
- AC29 (NFR5) [manual]. When initial setup is complete, the feature shall run with no routine action by the author.

## 9. Open Questions
1. What late-publication tolerance is acceptable? The author wants a schedule to behave like a Publish click at that moment. A click emails immediate subscribers at that moment, and the site's only background job runs once a day, so meeting this needs a more frequent trigger. Publication and emails would then happen within that trigger's interval of the chosen time. The plan must propose the interval and check its effect on free-tier database usage.
2. The picker uses the device's time zone but reader-facing dates stay in Japan time. A post scheduled from abroad can therefore show a different calendar date to readers than the author picked. This is accepted unless the author objects.

## Changelog
- 1.0 (2026-11-02): Initial spec.
