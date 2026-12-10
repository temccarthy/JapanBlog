# Spec: Home Page Redesign — Monthly Timeline, Load as You Scroll, Quieter Nav

> **Status (Dec 2026):** the visual parts (newest post, month cards, search in the top bar, top-bar tidy-up, short places) are being built first. Loading as you scroll was specified here but **moved to [020-load-as-you-scroll](../020-load-as-you-scroll/spec.md)**, which supersedes the deferred requirements below; until it lands, 007's paging stays, with its page controls below the month list.

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
A design review of the site (the impeccable critique, Dec 2026) found the home page reads like a generic feed: a search box first, a big photo with the title printed over it, then identical cards with titles cut off and none of the writing showing. This spec reworks the home page so the newest post leads with its opening lines, earlier posts are grouped by month, and more posts load as the reader scrolls instead of through page numbers. It also moves search out of the page into the top bar, and tidies the desktop top bar so tools take less room than pages.

It knowingly reverses two decisions in [007-timeline-browsing](../007-timeline-browsing/spec.md): its "Infinite scroll" Non-Goal (paging is replaced by loading as you scroll) and the search box's place at the top of the timeline. Sorting and keyword search themselves are unchanged. Fonts and colours were settled separately (DESIGN.md, v1.23–1.24) and are not part of this spec.

The layouts were chosen from side-by-side mockups at real phone and laptop sizes.

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- The first post in the current order (the newest, unless the reader switched to oldest first) leads the home page, so switching the sort doesn't change the page's shape: its photo, date and place, title, and its opening lines, with a clear way to read it. The title sits beside or below the photo, never on top of it.
- Earlier posts are grouped under month headings, each shown as a compact card with a small photo, date and place, the title, and one line of its opening. One column on phones, two on desktop.
- More posts appear automatically as the reader scrolls; there are no page numbers. *(Deferred; see Status.)*
- Search is one tap from any page and takes no space on screen until it's opened.
- The desktop top bar spends its room on pages, not tools: search, the notification bell and the account actions are icons.
- Places read as short, human names rather than full postal addresses.

## 3. Non-Goals
<!-- Explicitly out of scope, not currently committed to any version. -->
- A "new since your last visit" marker on posts. It was mocked up and rejected.
- Page numbers (once loading as you scroll lands), or jumping to a specific page or month.
- Redesigning the galleries list page. It only adopts load-as-you-scroll, because it shares the timeline's query and paging (010-galleries), so the two don't end up with two different mechanisms.
- Redesigning the post page or admin pages. Those are separate steps of the same design work.
- Making Admin a one-click button in the top bar. Considered; parked for now (it stays inside the account menu on desktop and the menu on phones, as today on phones).

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As a reader, I open the site and immediately see the newest post's photo, title and first lines, and can tap through to read it.
- As a reader, I scroll down past the newest post and see earlier posts grouped by month, and more keep appearing as I keep scrolling.
- As a reader, I open a post from far down the list, read it, press back, and land where I was in the list, not at the top.
- As a reader, I tap the magnifier in the top bar from any page, type a word, and see matching posts.
- As a reader, I switch to oldest first and read the year from the beginning.
- As a reader using a keyboard or a screen reader, I can load more posts without relying on scrolling, and I'm told when more have loaded.
- As the author on desktop, I open the account menu to get to Admin or to log out.
- As a reader on the galleries page, more galleries load as I scroll, just like posts.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- newest post -->
The system must
- show the newest published post first on the home page, with its photo (if any), publish date, short place, title, an excerpt of its opening, and a link to read it
- not overlay the newest post's title on its photo
- show the newest post this way only in the default view (newest first, no search)

<!-- earlier posts -->
The system must
- group the remaining posts under headings for the month and year they were published, in the site's timezone (Japan)
- show each as a card with a thumbnail (omitted for posts with no media), publish date, short place, title, and a one-line excerpt
- clamp long titles to two lines, ending in an ellipsis, without widening the card
- lay cards out in one column on phones and two columns on desktop, in reading order (left to right, then down) within each month
- not show a media-count badge on list cards

<!-- loading as you scroll (deferred; see Status) -->
The system must
- load the next batch of posts automatically when the reader nears the end of the list
- also offer a visible "Load more posts" control that does the same, for keyboard users and as a fallback
- announce to assistive technology when more posts have loaded, and say when every post has been shown
- never show the same post twice, even if a new post is published while the reader is scrolling
- return a reader who goes to a post and comes back to the same place in the list, with the same posts loaded
- keep the active sort and search in the page's address, so a shared link reproduces them; links from 007 that include a page number still work (they open at the start of the list)

<!-- search and sort -->
The system must
- show a search button in the top bar on every page, for every reader, on phones and desktop
- open a search field under the top bar when the button is pressed, and keep it open while a search is active, showing the query and a way to clear it
- search posts from anywhere except the galleries pages, where it searches galleries
- show search results as a plain list of matching cards (no newest-post feature, no month headings), keeping 007's match excerpt and "no posts found" message
- offer a "Newest first / Oldest first" switch beside the "Posts" heading

<!-- top bar -->
The system must
- on desktop, show the pages (Home, Galleries, Map, Subscribe, About) as words, then search, the notification bell (author only) and an account button, as icons
- put Admin (author only) and Log out in the account button's menu, which closes on an outside click or Escape
- on phones, keep the menu list of pages with Admin (author only) and Log out at the end of it, and add the search button beside the menu button
- close the phone menu on a tap outside it or Escape, returning focus to the menu button (critique F14; today only the X closes it)

<!-- places -->
The system must
- display place labels in their short form on cards and the newest post (at most the first two parts of an address-style label, dropping postcodes and the country), while the post page keeps the full label

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md). Specific to this spec:
- Accessibility: everything works with a keyboard and at large text sizes; loading never depends only on scrolling; motion respects reduced-motion.
- Security: loading more posts checks the reader's session itself, the same defense in depth as every other role-dependent entry point (lib/require-author.ts).
- Performance: the first screen renders on the server as today; each further batch is one round trip.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
No new entities and no migrations. Everything is a view over existing **Post**, media and location data.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- On a 390 × 664 phone screen, the newest post's photo, title and opening lines are visible without scrolling.
- A reader can scroll from the newest post to the first post of the year without pressing anything. *(Deferred.)*
- After opening a post from the third batch and pressing back, the reader is at the same card. *(Deferred.)*
- Search is reachable in one tap from every page and takes no space until opened.
- The desktop top bar in author mode at 1024px has at least 200px of free space.
- The impeccable detector reports no findings on the home and galleries pages.

## 9. Open Questions
<!-- Anything genuinely undecided. -->
Resolved in [plan.md](plan.md): batch size, how batches are fetched, how dedupe and back-navigation restore work, and the short-label rule.
