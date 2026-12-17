# Plan: Home Page Redesign

Technical plan for [spec.md](spec.md). Task-level steps are in [tasks.md](tasks.md).

Rules that hold throughout:

- **Defense in depth stays.** The load-more Server Action checks the session itself as its first step; proxy.ts also gates it, as it gates everything.
- **Logic that must not be an endpoint lives outside "use server" files** (017-architecture-deepening). The batch query and its parameter validation are plain modules; the "use server" file holds one thin wrapper.
- **No migrations.**
- **Visual design follows DESIGN.md** (Indigo harbour, Shippori Mincho titles, Zen Kaku body, rem-only type) and the mockups the user picked: the monthly layout (B), search behind a top-bar magnifier, nav option 1.

---

## 1. Batches instead of pages

`lib/posts.ts` `getTimelinePosts({ sort, q, page })` becomes `getTimelineBatch({ kind, sort, q, offset, limit })`:

- Same where clause, same order (pinned galleries first for `kind: "gallery"`, then publishedAt, then id).
- Fetches `limit + 1` rows and returns `{ items, hasMore }`. The extra row replaces the `count(*)` query, which only existed to render "Page X of Y" and clamp stale page links. One round trip instead of two.
- Offset-based, not keyset. A keyset cursor is awkward with the galleries' pinned-first ordering, and the only way offset goes wrong is a post being published mid-scroll, which shifts later rows by one. The client drops any item whose id it already has, so that case can't show a duplicate; at worst one post is skipped until the reader reloads, which for a solo author publishing a few times a week is acceptable.
- Batch size: 20 (today's page size), kept as `TIMELINE_BATCH_SIZE` in `lib/timeline.ts`.
- `parseTimelineParams` drops `page` and keeps `sort` and `q`. A `?page=` param in an old link is ignored, which lands the reader at the start of the list (spec §5).

Each item carries only what a card needs, as plain serializable data: id, title, publishedAt (ISO string), short place, excerpt (`excerptFromMarkdown`, already used for text-only featured posts), the search snippet when searching, and one representative media (photo thumbUrl/blobUrl, or video youtubeId). That reuses `getRepresentativeMediaByPost` and `getPrimaryLocationsByPost` (one query each, no N+1).

## 2. Loading more: a Server Action

Next's own docs (`node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md`, "useEffect") give an intersection observer calling a Server Action as the infinite-scroll pattern, and note that Server Functions run one at a time. That's fine here, because only one batch is ever in flight.

- `lib/timeline-batch.ts` (plain server module): `loadTimelineBatch(raw)` validates `{ kind, sort, q, offset }` (kind is "post" or "gallery"; offset is an integer from 0 to 5000; q trimmed and capped at 200 characters), then calls `getTimelineBatch`.
- `lib/actions/timeline.ts` ("use server"): `loadMoreTimeline(raw)` calls `getSession()`, returns nothing useful without a role, then calls `loadTimelineBatch`. It's readable by both roles, as the timeline is today.
- The first batch is still rendered on the server in `page.tsx`, so the first screen is unchanged in speed and works before JavaScript loads.

## 3. The list component

`components/TimelineList.tsx` (client):

- Props: `kind`, `sort`, `q`, the server-rendered first batch, `hasMore`, `groupByMonth`, and which card to render ("post" or "gallery").
- Keeps `items` in state and drops duplicates by id when a batch arrives.
- Month headings come from a pure helper `groupByMonth(items)` in `lib/timeline.ts`, using an `Intl` month formatter in Asia/Tokyo so headings agree with `formatDate`. Grouping runs over everything loaded, so a month that spans two batches gets one heading.
- A sentinel element observed with `IntersectionObserver` (rootMargin about 800px) triggers the next batch. A real "Load more posts" button sits under the sentinel, both as the keyboard path and as the fallback if the observer doesn't fire.
- A visually hidden `aria-live="polite"` region says "Loaded 20 more posts" or "That's every post". The spinner is static under reduced motion.
- **Back-navigation restore.** Before a card link navigates, it saves `{ key: sort+q, count, scrollY }` to `sessionStorage`. On mount, if the saved key matches and count is more than the first batch, the component loads the remaining items in one action call (`limit = count - 20`), then restores `scrollY`. It's wrapped in try/catch: if storage is unavailable it just starts at the top. This handles the app router remounting the client list on back navigation.

`components/PostCard.tsx` renders a post card (month layout): 60px thumbnail (none for text-only posts), date and short place, title (`line-clamp-2`), and a one-line excerpt. The gallery card keeps the galleries page's current look, moved out of `galleries/page.tsx` into `components/GalleryCard.tsx`, so both lists can render it from data.

## 4. Home page

`app/(authenticated)/page.tsx`:

- Default view (newest first, no search): a `LeadPost` (server component) with a 3:2 photo, then dateline, title, excerpt and "Read the post". It stacks on phones; on desktop the photo sits left (about 57%) and the text right. No title overlay, no media-count badge, no placeholder gradient: a post with no media shows its text only.
- Then a "Posts" heading with the Newest/Oldest switch (a link that toggles `?sort=`), then `TimelineList` grouped by month, two columns from `lg`.
- Oldest-first: no lead post; the month-grouped list ascends.
- Search (`?q=`): no lead, no month headings; a flat list of matching cards with their snippets, a "No posts match …" message for zero results, and the same load-more.
- Deleted: `components/Pagination.tsx`, the search bar and sort buttons at the top of the timeline (the TimelineControls usage), and the `hover:bg-hover` hero overlay.

## 5. Search in the top bar

- `components/SiteNav.tsx` gets a search button (magnifier icon, `aria-expanded`, `aria-controls`) on phones and desktop.
- Pressing it reveals a search row under the header, containing a reworked `TimelineControls` search input (keeping its 300ms debounce from 007's plan) that targets `/?q=`, or `/galleries?q=` when the current path is under `/galleries`. The placeholder says "Search posts…" or "Search galleries…" to match.
- The row starts open whenever the current URL has `q`, showing the query and a clear button that removes `q`. Escape closes an empty row.
- The galleries page loses its own inline search bar, since the top bar now does it.

## 6. Desktop top bar

- Links: Home, Galleries, Map, Subscribe, About. Admin leaves the row.
- Then search, then the bell (author only, unchanged), then an account button (person icon, `aria-label="Account"`) that opens a menu with Admin (author only) and Log out.
- The menu reuses `OverflowMenu`'s outside-click and Escape behaviour: either OverflowMenu is generalised to accept a custom trigger icon and alignment, or the shared logic moves into a small hook. Pick whichever keeps OverflowMenu's existing callers untouched.
- Phones: the menu list stays as it is (pages, then Admin, then Log out), and the search button sits left of the menu button. The open menu gets the same outside-pointerdown and Escape handlers (shared with the account menu), and focus returns to the menu button on close (F14).
- Measured in the mockup: author mode at 1024px leaves about 300px free (66px with today's items plus a search field).

## 7. Short place labels

`lib/format-location.ts` `shortLocationLabel(label)`: split on commas, trim, drop parts that are a postcode (digits with an optional hyphen) or the country ("Japan", "日本"), keep the last two that remain (city and prefecture), and join them with ", ". Examples:

- "長崎市平和公園, 岡町, 長崎市, 長崎県, 850-8685, 日本" becomes "長崎市, 長崎県"
- "Unzen Hells, Unzen, Nagasaki" becomes "Unzen, Nagasaki"
- "Hirado, Nagasaki" stays "Hirado, Nagasaki"

It's used on cards and the lead post only. The post page's location list and map keep the full label.

## 8. Tests (targeted, per the constitution)

- Unit (Vitest):
  - `shortLocationLabel`: the examples above, plus empty input, a single part and whitespace.
  - `groupByMonth`: a month boundary in Japan time that's still the previous month in UTC (the Sports day mock post is exactly this case), plus ascending and descending order.
  - `parseTimelineParams` without `page`, and `loadTimelineBatch` validation (bad kind, negative or huge offset, overlong q).
- E2E (security-critical path): calling the load-more action without a session returns no posts. Existing access-control and post-visibility specs must still pass; their checks are adjusted wherever they relied on pagination markup.
- Manual, via scripts/run-e2e-dev.sh and the headless screenshot scripts:
  - phone 390×664 and desktop 1280×720 screenshots
  - large-text (150%) pass
  - the back-navigation restore
  - keyboard load-more
  - the detector scan for 0 findings

## 9. Docs and versioning

- `specs/007-timeline-browsing/spec.md`: a note at the top saying paging and the search box placement are superseded by 018.
- README specs list: add 018.
- DESIGN.md: Layout and Components sections updated for the lead post, month cards and nav.
- package.json: minor bump (new behaviour).

## Risks

- **Back-navigation restore** is the fiddly part: timing the scroll restore after the extra batch renders. If it proves flaky, fall back to restoring only the loaded count (the reader is then near, not exactly at, their card), and record that.
- **Offset drift** when a post is published mid-scroll can skip one post until reload (see §1). Accepted.
- **Server Actions run one at a time.** A slow batch delays any other action the reader fires meanwhile (e.g. posting a comment). That can't happen on the list pages themselves, so it's acceptable.
