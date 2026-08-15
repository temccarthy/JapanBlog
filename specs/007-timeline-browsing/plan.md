# Plan: Timeline Browsing — Sorting, Search, Paging

Technical plan for [spec.md](spec.md). See [constitution.md](../constitution.md)
for the cross-cutting principles this plan is answerable to.

## 1. URL as the source of truth

Sort, search, and page all live in the timeline's own query string —
`?sort=old&q=kyoto&page=2` — rather than client-side component state. This is
what makes a given view shareable (spec scenario 5) with zero extra
plumbing: the URL *is* the state, so a copy-pasted link reproduces it exactly.
It also keeps `app/(authenticated)/page.tsx` a plain Server Component reading
`searchParams`, consistent with how `app/login/page.tsx` already reads
`?next=`.

Params:
- `sort` — `new` (default, omitted from the URL when default) or `old`.
- `q` — trimmed search string, omitted when empty.
- `page` — 1-indexed, omitted when `1`.

Omitting default/empty values keeps the common case (`/`) clean instead of
always carrying `?sort=new&q=&page=1`.

## 2. Query layer

**`lib/posts.ts` gets a new `getTimelinePosts(params)`** that owns the
query-building the current `app/(authenticated)/page.tsx` inlines today:

- **Parsing/clamping is a small pure function**, `parseTimelineParams(raw:
  { sort?: string; q?: string; page?: string })`, exported separately so it's
  unit-testable in isolation from the DB call (see §6). It's the one piece of
  this feature with real edge cases: an unrecognized `sort` value, `page=0`,
  `page=-1`, `page=abc`, or a `page` past the last page all need to resolve
  to *something* sane rather than a broken query or a 500. Resolution: `sort`
  falls back to `"new"` on anything but `"old"`; `page` falls back to `1` on
  anything that doesn't parse as a positive integer; an out-of-range page
  (beyond the last page for the current result set) is clamped server-side
  to the last valid page rather than erroring or rendering empty — a stale
  bookmarked link should still land somewhere useful.
- **Filtering:** `isNotNull(posts.publishedAt)` (unchanged from today) plus,
  when `q` is non-empty, `or(ilike(posts.title, `%${q}%`), ilike(posts.body,
  `%${q}%`))`. `ilike` is Postgres case-insensitive substring matching —
  covers the "case-insensitive" requirement directly, no manual
  `.toLowerCase()` needed on either side.
  - **Known, accepted limitation:** `body` is stored as raw Markdown (per
    001's plan §4), so search matches against Markdown source, not rendered
    text — `**Kyoto**` matches a search for `Kyoto` fine, but a search
    wouldn't distinguish `# Kyoto` (heading) from prose. Stripping Markdown
    syntax before matching is real added complexity for a marginal precision
    gain; not worth it against constitution principle 4.
  - **No fuzzy/typo-tolerant matching** — confirmed nothing like it exists
    elsewhere in this codebase (no `pg_trgm`, no fuzzy-matching library), so
    this isn't a deviation from precedent. Stays a spec Non-Goal; `ilike`
    substring matching is exact-but-case-insensitive only.
- **Sorting:** `orderBy(sort === "old" ? asc(posts.publishedAt) :
  desc(posts.publishedAt))`.
- **Paging:** `limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE)`, plus a
  separate `count()` query (same `where` clause, no `orderBy`/`limit`) to
  compute `totalPages` — needed both to clamp `page` (above) and to render
  "Page X of Y" / disable the "Next" control on the last page.
- Returns `{ posts, page, totalPages, totalCount }`.

**`PAGE_SIZE = 20`**, per the spec's open-question range.

## 2a. Body-match snippets

Search already matches against both `title` and `body` (§2) — but a hit
inside `body` with no visible title match is otherwise unexplained to the
reader ("why did this post match my search?"). So: when a post matches on
`body` and *not* on `title`, `getTimelinePosts` also returns a short plain-
text excerpt around the first match, and the card renders it under the
title with the matched term bolded — the familiar search-engine-result
pattern.

- **`lib/posts.ts` — `buildSnippet(body: string, query: string): string |
  null`.** Runs only when `q` is set and the post's `title` doesn't already
  match (no point computing an excerpt nobody needs to see). Strips the
  lightweight Markdown syntax likely to land mid-snippet and read as noise
  (`#`/`*`/`_`/`` ` ``/link brackets) — a small, targeted regex pass, not a
  full Markdown parse; this is a preview string, not rendered content, so it
  doesn't need `lib/sanitize.ts`'s rigor. Finds the first case-insensitive
  occurrence of `query` in the stripped text, takes a window of context
  around it (~50 chars each side), and prefixes/suffixes an ellipsis when
  the window doesn't reach the start/end of the body. Returns `null` if
  `query` isn't actually found in the stripped body (e.g. it only matched
  inside Markdown syntax that got stripped away) — the card falls back to
  showing no snippet rather than a misleading one.
- **`getTimelinePosts`** attaches the result as `searchSnippet?: string` on
  each returned post (only present when `q` is set and a snippet was
  found).
- **`components/SearchSnippet.tsx`** (new) — takes the snippet text and the
  current query, splits the text around case-insensitive matches, and
  renders the matched substring in `<strong>`. Plain React children, not
  `dangerouslySetInnerHTML` — React escapes the rest by default, so this
  needs no separate sanitization step even though the source is
  reader-triggered search input echoed back into the page.
- Rendered as a muted, truncated line under the title on both the hero card
  and grid items, only when `searchSnippet` is present.

## 3. Rendering — hero treatment stays, just per-page

Today's `[featured, ...rest] = publishedPosts` split (first post gets the
big hero card, rest get the grid) is kept exactly as-is, just applied to
`postsForThisPage` instead of the full unfiltered list. No special-casing
for "only page 1" or "only when not searching" — simpler, and a search
result's or page 2's top hit getting the same visual prominence the
newest post gets today is a reasonable, not surprising, behavior.

When `totalCount === 0` (including "no posts yet" today's empty state
already handles, and now "search matched nothing"), render one message
component in place of both the hero and the grid — distinguish the two
cases in copy ("No posts yet." vs. `No posts match "kyoto".`) since they
mean different things to a reader.

## 4. Controls — one client component, URL-driven

**`components/TimelineControls.tsx`** (new, client component) renders the
sort toggle and search input, and is the only new client-side interactivity
this feature needs:

- Reads current `sort`/`q` via `useSearchParams()`.
- Sort toggle: two-state pill (New / Old), same visual language as
  `Button`'s `ghost` variant — clicking calls `router.push` with the flipped
  `sort` param, `page` reset to 1 (changing sort/search while sitting on
  page 3 of the old view would otherwise silently show unrelated results).
- Search input: **debounced 300ms** before it calls `router.push` — typing
  shouldn't re-query (and re-render the Server Component) on every
  keystroke. Also resets `page` to 1 on change, same reasoning as sort.
  No minimum query length (spec's open question, resolved) — an empty
  string just omits `q` entirely, showing the unfiltered timeline.
- Uses `router.push(..., { scroll: false })` — re-sorting or searching
  shouldn't yank the reader's scroll position back to the top.
- **Sort control is responsive, not just restyled.** At `sm` and up it's the
  two-pill Newest/Oldest toggle. Below `sm`, that toggle plus a full-width
  search bar doesn't fit one row and wrapping it to a second row pushes
  real content down for a control most readers don't touch — so on mobile
  it collapses to a single icon button (a small popover menu with the same
  two options), keeping search and sort on one compact row. Both markups
  render always; Tailwind's `sm:hidden` / `hidden sm:flex` pick one per
  breakpoint — simpler than conditionally rendering off a JS media-query
  hook, and avoids a hydration mismatch from guessing viewport size on the
  server.

**`components/Pagination.tsx`** (new) — simple Prev/Next links (not a full
page-number strip; unnecessary complexity for a personal blog's realistic
post count) plus a "Page X of Y" label, rendered only when `totalPages > 1`.
Built as plain `<Link>`s (not client-side `router.push`) carrying the full
current query string forward with `page` swapped — so pagination works
without JS and satisfies the "preserve sort/search across pages" requirement
by construction (it's just reading the params already in the page's own URL
and re-emitting them).

## 5. `app/(authenticated)/page.tsx` changes

- Reads `searchParams: Promise<{ sort?: string; q?: string; page?: string }>`
  (same pattern as `app/login/page.tsx`), passes the resolved object into
  `parseTimelineParams`.
- Calls `getTimelinePosts(parsed)` instead of the current inline
  `db.select()...`.
- Renders `<TimelineControls>` above the hero/grid, and `<Pagination>` below
  the grid.
- `getRepresentativePhotosByPost` call is unchanged, just scoped to the
  current page's post IDs instead of every published post — this is
  actually a small efficiency win (today it fetches photos for every
  published post on every load; paging naturally bounds that to
  `PAGE_SIZE` posts' worth).

## 6. Testing

Per constitution principle 5 (targeted testing):

- **Unit (Vitest):** `tests/unit/timeline-params.test.ts` covers
  `parseTimelineParams` — the one piece of non-trivial logic here (clamping/
  fallback behavior for malformed `sort`/`page`, out-of-range `page`
  clamped to last page, empty vs. whitespace-only `q` both treated as "no
  search"). This is the same category the constitution already calls out
  (sanitization, digest-batching, cadence math) — small, pure, easy to get
  an off-by-one wrong in.
- **Unit (Vitest):** `tests/unit/build-snippet.test.ts` covers
  `buildSnippet` — another small pure function with real edge cases: match
  right at the start/end of the body (no ellipsis needed on that side),
  match only inside stripped Markdown syntax (must return `null`, not a
  false positive), multi-byte/emoji content near the window boundary, and
  case-insensitive matching against a mixed-case query.
- **Everything else is manual:** sort toggle, search-as-you-type behavior
  and debounce feel, pagination controls, no-results message, hero-card
  behavior on page 2 / search results, snippet rendering/highlighting on
  both the hero and grid cards, shared-link round-trip (paste a URL with
  `?sort=old&q=...&page=2` cold and confirm it renders that exact view).
  None of this is security-critical or complex-enough logic to justify E2E
  coverage under principle 5.

## 7. Open Questions

- None currently — page size, URL-as-state, and debounce/minimum-length
  were resolved above and reflected back into spec.md §9.
