# Spec: Timeline Browsing — Sorting, Search, Paging

> **Superseded in part (Dec 2026):** [018-home-redesign](../018-home-redesign/spec.md) moves the search box into the top bar and moves the sort switch beside the "Earlier posts" heading. Paging is replaced by [020-load-as-you-scroll](../020-load-as-you-scroll/spec.md) (v1.28.0): there are no page numbers, and an old `?page=` link opens at the start of the list.

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
As the timeline grows past a handful of posts, readers need more than a single newest-first list to find what they're looking for. This spec adds sorting, keyword search, and paging to the timeline. It knowingly reverses the "no search/filtering" [Non-Goal in 001](../001-japan-blog-mvp/spec.md) — that made sense for a near-empty v1 timeline, less sense once there's a real backlog of posts. Tag- or location-based filtering is explicitly deferred to a later spec (see Non-Goals).

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- Readers can sort the timeline by date, newest first (the current default) or oldest first.
- Readers can search posts by keyword and see only matching results.
- Readers see a clear message when a search matches nothing, instead of a blank list.
- Long timelines are broken into pages so browsing stays fast and manageable.

## 3. Non-Goals
<!-- Explicitly out of scope, not currently committed to any version. -->
- Filtering by tag, location, or category — deferred to [008-post-locations](../008-post-locations/spec.md); this spec's paging/sorting/search should be designed so that spec can add a filter axis without a rewrite.
- Fuzzy or typo-tolerant search — exact/substring keyword matching is sufficient.
- Saved searches or search history.
- Infinite scroll — paging uses discrete pages (see Open Questions for page size).

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As a reader, I switch the timeline from newest-first to oldest-first and see the order update.
- As a reader, I type a keyword into search and see only posts matching it.
- As a reader, I search for something that doesn't match any post and see a clear "no posts found" message rather than an empty screen.
- As a reader, I browse past the first page of the timeline and can move to the next page and back.
- As a reader, if view state is preserved in the link (see Open Questions), I follow a shared link and land on the same sort/search/page as whoever shared it.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- sorting -->
The system must
- allow readers to sort the timeline by publish date, newest first (default)
- allow readers to sort the timeline by publish date, oldest first

<!-- search -->
The system must
- allow readers to search posts by keyword
- match search keywords against post titles and body text
- perform matching case-insensitively
- show a text excerpt from the post body when a post matches on body text but not on its title, so the reader can see why it matched
- display a clear message when a search returns no matching posts

<!-- paging -->
The system must
- paginate the timeline once the number of posts exceeds a defined page size
- allow readers to navigate between pages of results
- preserve the active sort and search when navigating between pages

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md) for cross-cutting principles that apply to this spec (responsive, low cost, reader privacy, sustainable maintenance, targeted testing).

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
No new entities. Sorting, search, and paging are all derived views over existing **Post** data (per 001) — nothing new to store.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- A reader can switch sort order in 1 click and see the change reflected immediately.
- A reader can find a specific post by title keyword in under 30 seconds, even with 50+ posts published.
- A reader searching for a term with no matches gets an unambiguous "no results" message, never a blank or broken-looking page.

## 9. Open Questions
<!-- Anything genuinely undecided. -->
Resolved in [plan.md](plan.md):
- Page size: 20 posts per page.
- Sort/search/page state lives in the URL as query params (`?sort=old&q=kyoto&page=2`), so any view is shareable via link, consistent with 001's link-sharing goal.
- No minimum query length. Search input is debounced client-side (300ms) before it updates the URL/re-queries, so it doesn't fire on every keystroke.
