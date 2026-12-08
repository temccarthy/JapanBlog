# Tasks: Home Page Redesign

Ordered; each group is one commit, verified before the next. See [plan.md](plan.md).

**Moved to [020-load-as-you-scroll](../020-load-as-you-scroll/tasks.md):** A3, A4, A5, B2, B3, C3, and the load-as-you-scroll parts of E1 and E3. They stay unchecked here for the record; track them in 020.

## A. Data: batches and short labels
- [x] A1. `lib/format-location.ts` `shortLocationLabel` + unit tests (plan §7)
- [x] A2. `lib/timeline.ts`: `groupByMonth` (Asia/Tokyo) + unit tests (`TIMELINE_BATCH_SIZE` and dropping `page` from `parseTimelineParams` wait for the deferred paging work)
- [ ] A3. `lib/posts.ts`: `getTimelineBatch` (limit+1, `hasMore`, card data incl. excerpt/short place/media) replacing `getTimelinePosts`
- [ ] A4. `lib/timeline-batch.ts` validation + unit tests; `lib/actions/timeline.ts` `loadMoreTimeline` with its own `getSession()` check
- [ ] A5. E2E: load-more action without a session returns no posts

## B. List component and cards
- [x] B1. `components/PostCard.tsx`, `components/GalleryCard.tsx` (moved from galleries/page.tsx)
- [ ] B2. `components/TimelineList.tsx`: dedupe, month grouping, observer + "Load more posts" button, aria-live, reduced motion
- [ ] B3. Back-navigation restore via sessionStorage (plan §3), with the documented fallback if flaky

## C. Pages
- [x] C1. Home: `LeadPost`, "Posts" heading + sort switch, month list, search results view; top-of-page controls deleted (Pagination stays under the list until A3/B2 land)
- [x] C2. Galleries list: gallery cards from `components/GalleryCard.tsx`, no inline search, Newest/Oldest switch (the `TimelineList` part waits on B2; 007 paging stays)
- [ ] C3. Adjust existing e2e checks that relied on pagination markup; full e2e suite green

## D. Top bar
- [x] D1. Search button + search row in SiteNav (phones + desktop), context-aware target, open when `q` present, clear button
- [x] D2. Desktop: Admin out of the link row; account menu (Admin, Log out) reusing OverflowMenu behaviour; phone menu unchanged
- [x] D3. Mobile menu: search button beside the hamburger; closes on outside tap and Escape, focus back to the button (F14)

## E. Verify and document
- [ ] E1. Screenshots phone 390×664 / desktop 1280×720 / 150% text; keyboard pass; back-nav restore; detector 0 findings
- [x] E2. 007 spec supersession note, README specs list, DESIGN.md Layout/Components
- [ ] E3. Minor version bump with the final shipping commit
