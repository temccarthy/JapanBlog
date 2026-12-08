# Tasks: Load as You Scroll

Ordered; each group is one commit, verified before the next. See [plan.md](plan.md).

## A. Data
- [x] A1. `lib/timeline.ts`: `TIMELINE_BATCH_SIZE`; `parseTimelineParams` drops `page` (update its unit tests)
- [x] A2. `lib/posts.ts`: `getTimelineBatch` (limit+1, `hasMore`, serializable card data) replacing `getTimelinePosts`
- [x] A3. `lib/timeline-batch.ts` validation + unit tests; `lib/actions/timeline.ts` `loadMoreTimeline` with its own `getSession()` check
- [x] A4. E2E: load-more action without a session returns no items

## B. List and seal
- [x] B1. `components/TimelineList.tsx`: dedupe, month grouping, observer, load-more link, loading / failed / done states, aria-live
- [x] B2. `components/EndSeal.tsx`: button, captions, stamp press, reduced motion
- [x] B3. Back-navigation restore via sessionStorage, with the documented fallback if flaky

## C. Pages
- [x] C1. Home: `TimelineList` for the month list and search results; lead post rule without `page`
- [x] C2. Galleries: `TimelineList` in the gallery grid
- [x] C3. Delete `components/Pagination.tsx`; adjust e2e checks that relied on it; full e2e suite green

## D. Verify and document
- [x] D1. `scripts/seed-e2e-mock.ts` `--many` filler
- [x] D2. Manual pass (plan §7) at phone and desktop sizes; detector 0 findings
- [x] D3. DESIGN.md, 007 note, README specs list
- [x] D4. Minor version bump with the shipping commit
