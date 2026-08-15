# Tasks: Timeline Browsing — Sorting, Search, Paging

Derived from [plan.md](plan.md) and [spec.md](spec.md). `[P]` marks tasks
that touch disjoint files and can be done in any order relative to other `[P]`
tasks in the same phase — everything else is sequential as listed.

## Phase 1: Query layer

- [ ] T001 `lib/posts.ts` — `parseTimelineParams(raw)`: parses/clamps `sort`
      (`"new"` | `"old"`, defaults to `"new"` on anything else), `page`
      (positive integer, defaults to `1` on anything that doesn't parse),
      `q` (trimmed; empty/whitespace-only treated as absent). Exported as a
      standalone pure function, no DB access — this is what T006 unit-tests.
- [ ] T002 `lib/posts.ts` — `getTimelinePosts(parsed)`: builds the `where`
      clause (`isNotNull(publishedAt)` plus `ilike` over title/body when `q`
      is set), applies `sort` via `orderBy`, runs a `count()` query against
      the same `where` to compute `totalPages`, clamps `page` to
      `totalPages` (min 1) before applying `limit(PAGE_SIZE).offset(...)`,
      returns `{ posts, page, totalPages, totalCount }`. `PAGE_SIZE = 20`
      (plan §2).
- [ ] T002a `lib/posts.ts` — `buildSnippet(body, query)`: strips lightweight
      Markdown syntax, finds the first case-insensitive match, returns a
      ~50-chars-either-side excerpt with ellipsis where truncated, or
      `null` if the query isn't found in the stripped text (plan §2a).
      `getTimelinePosts` calls this per post — only when `q` is set and the
      post's `title` doesn't already match — and attaches the result as
      `searchSnippet?: string`.

## Phase 2: Controls UI

Depends on Phase 1 only for the param shape it reads/writes; no DB coupling.

- [ ] T003 [P] `components/TimelineControls.tsx` — sort toggle (New/Old) and
      debounced (300ms) search input, both driving the URL via
      `router.push(..., { scroll: false })` with `page` reset to `1` on
      change (plan §4).
- [ ] T004 [P] `components/Pagination.tsx` — Prev/Next `<Link>`s carrying
      forward the current `sort`/`q` with `page` swapped, plus a "Page X of
      Y" label; renders nothing when `totalPages <= 1` (plan §4).
- [ ] T005 [P] No-results message — either inline in `page.tsx` or a small
      component, distinguishing "No posts yet." (empty timeline) from
      `No posts match "…".` (search with zero hits) (plan §3).
- [ ] T005a [P] `components/SearchSnippet.tsx` — renders excerpt text with
      the matched substring in `<strong>` via plain React children (no
      `dangerouslySetInnerHTML`); rendered under the title on hero/grid
      cards only when `searchSnippet` is present (plan §2a).

## Phase 3: Wire into the timeline page

Depends on Phases 1–2.

- [ ] T006 `app/(authenticated)/page.tsx` — read `searchParams` (`sort`,
      `q`, `page`), call `parseTimelineParams` then `getTimelinePosts`
      instead of today's inline `db.select()`; render
      `<TimelineControls>` above and `<Pagination>` below the hero/grid;
      swap the empty-state branch for T005's two-message version; render
      T005a's `<SearchSnippet>` under the title on hero/grid cards when
      present; scope `getRepresentativePhotosByPost` to the current page's
      post IDs (plan §5).

## Phase 4: Testing

- [ ] T007 [P] `tests/unit/timeline-params.test.ts` — unit tests for
      `parseTimelineParams`: unrecognized `sort`, `page=0`/`page=-1`/
      `page="abc"`, `q` with only whitespace, `q` with surrounding
      whitespace trimmed (plan §6).
- [ ] T007a [P] `tests/unit/build-snippet.test.ts` — unit tests for
      `buildSnippet`: match at the very start/end of the body, match only
      inside stripped Markdown syntax (expect `null`), case-insensitive
      match against a mixed-case query, window/ellipsis placement (plan
      §6).
- [ ] T008 Manual pass: sort toggle, search-as-you-type + debounce feel,
      pagination prev/next + boundary (first/last page), no-results
      message for both empty-timeline and zero-search-hits cases, hero
      card rendering correctly on page 2 and on search results, snippet
      excerpt + highlighting on body-only matches, and a cold paste of a
      `?sort=old&q=...&page=2` URL reproducing that exact view (plan §6).
