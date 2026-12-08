# Plan: Load as You Scroll

Technical plan for [spec.md](spec.md). Task-level steps are in [tasks.md](tasks.md). §1–§3 carry over 018's plan (§1–§3) for this part, updated for what's been built since.

Rules that hold throughout:

- **Defense in depth stays.** The load-more Server Action checks the session itself as its first step; proxy.ts also gates it, as it gates everything.
- **Logic that must not be an endpoint lives outside "use server" files** (017-architecture-deepening). The batch query and its validation are plain modules; the "use server" file holds one thin wrapper.
- **No migrations.**
- **Next 16 differs from training data.** Read `node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md` ("useEffect": an IntersectionObserver calling a Server Action) before writing the action or the observer.
- **Visual design follows DESIGN.md** and the mockup the user picked (the 終 seal, option D: https://claude.ai/artifact/SEzpS6dW3VNBpSpAV66k1h).

---

## 1. Batches instead of pages

`lib/posts.ts` `getTimelinePosts(params, kind)` becomes `getTimelineBatch({ kind, sort, q, offset, limit })`:

- Same where clause and order as today (pinned galleries first for `kind: "gallery"`, then publishedAt, then id), and the same LIKE escaping and search snippets.
- Fetches `limit + 1` rows and returns `{ items, hasMore }`. The extra row replaces the `count(*)` query, which only existed for "Page X of Y" and clamping stale page links.
- Offset-based, not keyset. A keyset cursor is awkward with pinned-first ordering. The only way offset goes wrong is a post published mid-scroll, which shifts later rows by one. The client drops any id it already has, so that can't show a duplicate; at worst one post is skipped until reload. Accepted for a solo author publishing a few times a week.
- `TIMELINE_PAGE_SIZE` in `lib/timeline.ts` is renamed `TIMELINE_BATCH_SIZE`, still 20.
- `parseTimelineParams` drops `page` and keeps `sort` and `q`. An old `?page=` is ignored and opens at the start.
- `totalCount === 0` checks on the pages become "first batch is empty".

Items are plain serializable data, since the list is a client component: what `PostCard` and `GalleryCard` already take, with `publishedAt` and `pinnedAt` as ISO strings, plus the representative media, media count (galleries), and the primary location label (posts). Reuse `getRepresentativeMediaByPost` and `getPrimaryLocationsByPost` (one query each, no N+1). `PostCard` no longer needs the body (it dropped its opening lines in 1.27.8), so don't send it.

## 2. Loading more: a Server Action

- `lib/timeline-batch.ts` (plain server module): `loadTimelineBatch(raw)` validates `{ kind, sort, q, offset, limit? }`: kind "post" or "gallery"; sort "new" or "old"; offset an integer 0–5000; limit an integer 1–200, default 20 (only back-navigation restore asks for more); q trimmed, capped at 200 characters, empty treated as none. Bad input returns an empty batch, not an error. Then calls `getTimelineBatch`.
- `lib/actions/timeline.ts` ("use server"): `loadMoreTimeline(raw)` calls `getSession()`, returns `{ items: [], hasMore: false }` without a role, else `loadTimelineBatch`. Readable by both roles.
- The first batch is still rendered on the server in each `page.tsx`.

## 3. The list component

`components/TimelineList.tsx` (client), used by the home page (month list and search results) and the galleries page:

- Props: `kind`, `sort`, `q`, `layout` ("months" | "flat" | "gallery-grid"), the first batch and its `hasMore`, `skipFirst` (the home page's lead post is item 0 of the first batch and is rendered by the server above the list; the list must still count it in its offset).
- State: `items`, and a status of `idle | loading | failed | done`.
- Dedupe by id when a batch arrives.
- Month headings from the existing `groupByMonth` in `lib/timeline.ts`, run over everything loaded, so a month spanning two batches gets one heading. The markup matches today's server-rendered month list exactly, so the first screen doesn't shift when the client takes over.
- A sentinel watched by `IntersectionObserver` (rootMargin about 800px) loads the next batch when `idle`. Only one batch in flight at a time.
- Under the list, by status:
  - `idle`: a "Load more posts" / "Load more galleries" text link (a real `<button>` styled as a link: brand colour, underline on hover, Label size). Keyboard path and fallback.
  - `loading`: the same spot shows a small static "Loading…" line (no spinner animation needed; keeps reduced motion trivial).
  - `failed`: "Couldn't load more posts." and a "Try again" link-styled button. The observer does nothing while `failed`; only "Try again" goes back to `loading`.
  - `done` with at least one item: the 終 seal (§4).
- A visually hidden `aria-live="polite"` region: "Loaded 20 more posts", the failure message, or the end caption when the last batch arrives.
- **Back-navigation restore.** Before a card link navigates, save `{ key: kind+sort+q, count, scrollY }` to `sessionStorage`. On mount, if the key matches and `count` is more than the first batch, load the rest in one call (`offset` = first batch length, `limit` = the difference, capped at 200), render, then restore `scrollY`. Wrapped in try/catch; no storage, or a mismatched key, starts at the top. If the scroll restore proves flaky, fall back to restoring only the count (the reader lands near their card), and record that here.
  - *As built:* the scroll restore is exact (same card, same scrollY, at phone and desktop sizes), so the fallback wasn't needed. The saved place is used once and removed. To keep a fresh visit (a nav link to Home after opening a card) at the top, the list restores only after a browser "back": the Navigation API's `navigate` event with type `traverse` marks it. `popstate` can't be used, because Next renders the page it goes back to before `popstate` fires, and Next's own `replace` navigation lands just before the list mounts, so only a `push` clears the mark. Where the Navigation API is missing, any return to the same view restores, as first planned.
  - *As built:* loads run in a `useTransition`, as Next's docs call a Server Action from an effect, so "Loading…" is the transition's `isPending` rather than a status of its own. Focus moves to the first new card after "Load more" or "Try again", and also when tabbing to the link started the load before it was pressed.

## 4. The 終 seal

`components/EndSeal.tsx` (client), rendered by `TimelineList` when `done`:

- A `<button type="button">` with `aria-label` set to the caption: a 36px square box with 6px corners, 1.5px `brand` border, 終 in `font-display` 600 at 22px in `brand`. 44px tap target (padding around the box). Centred, with about 48px above it.
- Caption by view: posts newest first "That's the first post."; posts oldest first "You're all caught up."; search results "That's every match."; galleries "That's every gallery." Passed in from the page, which knows the view.
- On press: a stamp press (scale down to about 0.88 and back, roughly 200ms, ease-out) via a CSS class toggled on press and removed on `animationend`, and the caption (Label size, `subtle`) appears under the seal and stays. Pressing again replays the stamp only. Under `prefers-reduced-motion: reduce` there's no animation; the caption still appears.
- The caption element is ordinary text (not live). The list's live region already announced it when the last batch loaded. *As built:* its line is held (hidden) from the start, so pressing the seal at the very bottom of a phone screen doesn't grow the page and push the caption out of view.

## 5. Pages

- `app/(authenticated)/page.tsx`: drops `page`; `hasLead` no longer checks `page === 1`. Renders `LeadPost` as today, then the "Posts" heading and sort switch, then `TimelineList` (`layout` "months", or "flat" when searching), with the first batch. Empty states unchanged.
- `app/(authenticated)/galleries/page.tsx`: same, `kind: "gallery"`, `layout` "gallery-grid" (today's 2/3-column grid), no month headings.
- Delete `components/Pagination.tsx` and every import of it.

## 6. Test data

The mock seed (`scripts/seed-e2e-mock.ts`) has fewer than 20 posts, so a batch boundary is never reached. Add an opt-in `--many` flag that also inserts 45 short text-only filler posts and 40 filler galleries dated through 2026, so both lists span three batches (59 posts, 44 galleries with the mock content; 25 galleries, as first planned, only reached two). Without the flag, the seed is unchanged.

## 7. Tests (targeted, per the constitution)

- Unit (Vitest): `loadTimelineBatch` validation (bad kind and sort, negative, fractional and huge offset, limit bounds, overlong and blank q); `parseTimelineParams` without `page`.
- E2E (security-critical): calling the load-more action without a session returns no items. *As built:* over HTTP, proxy.ts always turns an unauthenticated call away first. Even posted to the ungated /login, Next forwards the action to the page that uses it, through the proxy. So the E2E test replays a reader's real load-more request with no session to both / and /login and checks no posts come back, and a unit test (tests/unit/timeline-action.test.ts) covers the action's own session check. Adjust any existing checks that relied on pagination markup; the full suite must pass.
- Manual, via `scripts/run-e2e-dev.sh` with `--many` seeded, at phone 390×664 and desktop 1280×720:
  - scroll to the end on home (both orders), search and galleries
  - each caption
  - back-navigation from the third batch
  - keyboard-only load-more
  - offline failure and "Try again" (DevTools offline)
  - reduced motion
  - the impeccable detector scan (`node scripts/design-check.mjs scan`) with 0 findings

## 8. Docs and versioning

- 018 spec and tasks: point the deferred part to this spec (done with this spec).
- 007 spec: the supersession note names 020 for paging.
- DESIGN.md: Layout and Components gain the load-more link, the failure line and the End Seal.
- README specs list: add 020.
- package.json: minor bump with the shipping commit.

## Risks

- **Back-navigation restore** timing is the fiddly part (see §3's fallback).
- **Offset drift** when a post is published mid-scroll can skip one post until reload. Accepted.
- **Server Actions run one at a time.** A slow batch delays any other action fired meanwhile. Nothing else fires on the list pages, so it's acceptable.
- **The first screen must not shift** when the client list takes over from the server markup; keep the month-list markup identical.
