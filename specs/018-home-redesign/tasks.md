# Tasks: Home Page Redesign

Ordered; each group is one commit, verified before the next. See [plan.md](plan.md).

**Deferred for now (load as you scroll):** A3, A4, A5, B2, B3, C3. Build the rest first, keeping 007's paging below the month list until these land.

## A. Data: batches and short labels
- [ ] A1. `lib/format-location.ts` `shortLocationLabel` + unit tests (plan §7)
- [ ] A2. `lib/timeline.ts`: `TIMELINE_BATCH_SIZE`, `parseTimelineParams` without `page`, `groupByMonth` (Asia/Tokyo) + unit tests
- [ ] A3. `lib/posts.ts`: `getTimelineBatch` (limit+1, `hasMore`, card data incl. excerpt/short place/media) replacing `getTimelinePosts`
- [ ] A4. `lib/timeline-batch.ts` validation + unit tests; `lib/actions/timeline.ts` `loadMoreTimeline` with its own `getSession()` check
- [ ] A5. E2E: load-more action without a session returns no posts

## B. List component and cards
- [ ] B1. `components/PostCard.tsx`, `components/GalleryCard.tsx` (moved from galleries/page.tsx)
- [ ] B2. `components/TimelineList.tsx`: dedupe, month grouping, observer + "Load more posts" button, aria-live, reduced motion
- [ ] B3. Back-navigation restore via sessionStorage (plan §3), with the documented fallback if flaky

## C. Pages
- [ ] C1. Home: `LeadPost`, "Earlier posts" heading + sort switch, month list, search results view; delete Pagination + top-of-page controls
- [ ] C2. Galleries list: `TimelineList` with gallery cards, no inline search
- [ ] C3. Adjust existing e2e checks that relied on pagination markup; full e2e suite green

## D. Top bar
- [ ] D1. Search button + search row in SiteNav (phones + desktop), context-aware target, open when `q` present, clear button
- [ ] D2. Desktop: Admin out of the link row; account menu (Admin, Log out) reusing OverflowMenu behaviour; phone menu unchanged
- [ ] D3. Mobile menu: search button beside the hamburger; closes on outside tap and Escape, focus back to the button (F14)

## E. Verify and document
- [ ] E1. Screenshots phone 390×664 / desktop 1280×720 / 150% text; keyboard pass; back-nav restore; detector 0 findings
- [ ] E2. 007 spec supersession note, README specs list, DESIGN.md Layout/Components
- [ ] E3. Minor version bump with the final shipping commit
