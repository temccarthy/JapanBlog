# Spec: Load as You Scroll

> Takes over the deferred "loading as you scroll" part of [018-home-redesign](../018-home-redesign/spec.md), with the decisions made since (Dec 2026): a failure state, a visible end of the list, and the 終 seal.

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
The home page, the galleries page and search results still split into numbered pages (007-timeline-browsing). This spec replaces page numbers with loading as you scroll. More posts appear as the reader nears the bottom, a quiet link does the same for keyboard users, and the list ends with a small 終 ("end") seal. Tapping the seal says, in words, that there's nothing more.

It completes 018's reversal of 007's "Infinite scroll" Non-Goal. Sorting and search are unchanged.

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- More posts appear by themselves as the reader scrolls; there are no page numbers.
- The galleries page and search results work the same way as the home page.
- A reader who opens a post and comes back lands where they were.
- A reader can always tell the difference between "still loading", "couldn't load" and "that's everything".
- Patchy signal never leaves the list stuck or retrying forever.

## 3. Non-Goals
<!-- Explicitly out of scope, not currently committed to any version. -->
- Page numbers, or jumping to a page or month.
- A total count ("42 posts").
- Restoring the reader's place after a full reload or on another device. Back navigation within one tab is enough.
- Any change to the cards themselves, the lead post, the month headings or the sort switch.
- Making the site work without JavaScript beyond the first batch (it already renders on the server).

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As a reader, I scroll down the home page and earlier posts keep appearing, month by month, until the first post of the year.
- As a reader, I open a post from far down the list, read it, press back, and I'm at the same card with the same posts loaded.
- As a reader on a train with patchy signal, more posts fail to load; I see a short message and a "Try again" link, and tapping it once I have signal carries on.
- As a reader at the very bottom, I see the 終 seal; I tap it, it gives a little stamp and tells me that's the first post.
- As a reader using a keyboard or a screen reader, I load more with a link, I'm told when more have loaded, and I'm told when I've reached the end.
- As a reader on the galleries page or in search results, more load as I scroll, just like posts.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- loading -->
The system must
- load the next batch automatically when the reader nears the end of the list, on the home page, the galleries page and search results
- show a visible "Load more posts" ("Load more galleries" on the galleries page) link under the list that does the same, styled as a quiet text link, not a button
- show that a batch is loading while it's in flight
- never show the same post twice, even if a new post is published while the reader is scrolling
- announce to assistive technology how many more have loaded

<!-- failure -->
The system must
- when a batch fails to load, show "Couldn't load more posts." ("…galleries." on the galleries page) with a "Try again" link in place of the load-more link
- stop loading automatically after a failure, until the reader taps "Try again"

<!-- the end -->
The system must
- when every item has been shown, replace the load-more link with the 終 seal: the character 終 in the Mincho face, indigo, in a small square box, centred under the list
- not show the seal when the list is empty (the existing "No posts yet" / "No posts match" message stays)
- make the seal a real button; pressing it plays a short stamp press and shows a caption under it, which stays shown
- skip the stamp press under reduced motion; the caption still appears
- word the caption by what the reader is viewing:
  - newest first: "That's the first post."
  - oldest first: "You're all caught up."
  - search results: "That's every match."
  - galleries page (either order): "That's every gallery."
- give the seal the caption as its accessible name, and announce the caption when the last batch loads, so screen-reader users get the same message without pressing it

<!-- returning and links -->
The system must
- return a reader who goes to a post and comes back to the same place in the list, with the same items loaded
- keep the active sort and search in the page's address; links from 007 with a page number still work and open at the start of the list
- show the lead post in the default view (newest first, no search) only, as today

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md). Specific to this spec:
- Security: loading more checks the reader's session itself, the same defense in depth as every other role-dependent entry point (lib/require-author.ts).
- Performance: the first screen renders on the server as today; each further batch is one round trip.
- Accessibility: loading never depends only on scrolling; everything works with a keyboard; motion respects reduced motion.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
No new entities and no migrations. Everything is a view over existing **Post**, media and location data.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- A reader can scroll from the newest post to the first post of the year without pressing anything.
- After opening a post from the third batch and pressing back, the reader is at the same card.
- With the network cut, a batch shows the failure message and stops; "Try again" with the network back carries on.
- The seal appears exactly once, only after the last item, and tapping it shows the right caption for each of the four views.
- Calling the load-more action without a session returns no posts.

## 9. Open Questions
<!-- Anything genuinely undecided. -->
Resolved in [plan.md](plan.md): batch size, how batches are fetched, dedupe, back-navigation restore, and the seal's motion.
