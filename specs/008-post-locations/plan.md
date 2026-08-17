# Plan: Post Locations & Map

Technical plan for [spec.md](spec.md). See [constitution.md](../constitution.md)
for the cross-cutting principles this plan is answerable to.

## 1. Schema — three nullable columns on `posts`, no new table

A location belongs to at most one post (spec §7), so it's three nullable
columns on the existing `posts` row rather than a separate `locations`
table with a foreign key — no join, no orphan-row cleanup, and "does this
post have a location" is just `latitude IS NOT NULL`.

```ts
// lib/db/schema.ts, on posts
latitude: doublePrecision("latitude"),
longitude: doublePrecision("longitude"),
// Always set together with latitude/longitude (both null or both set,
// enforced at the Server Action boundary — see §4) — the auto-filled or
// author-edited place name from spec §5. Never null when lat/lng are set;
// every location has a name by construction.
locationLabel: text("location_label"),
```

`doublePrecision` (not `numeric`) — coordinates are read-only display/query
values here, never summed or compared for exact equality, so float
imprecision has no correctness consequence and this matches how every other
new-ish numeric-ish value in this schema stays a plain type rather than
reaching for `numeric`.

Migration: `npx drizzle-kit generate` then apply, same flow as every prior
schema change in this codebase (see any of 002/003/007's plans).

## 2. Map stack — MapLibre GL + OpenFreeMap + Nominatim, no API keys

Per spec §6:

- **`maplibre-gl`** (new dependency) — the renderer, used directly via its
  vanilla JS API in a `"use client"` wrapper component rather than pulling
  in `react-map-gl` as an extra abstraction layer for what's two map
  instances in the whole app (editor picker, map page).
- **Style**: OpenFreeMap's hosted "liberty" style URL
  (`https://tiles.openfreemap.org/styles/liberty`) — no key, no signup,
  used as-is as MapLibre's `style` option.
- **`supercluster`** (new dependency) — the clustering math for the map
  page (spec §5's "cluster pins that are near each other"). Small,
  dependency-free, the de facto standard MapLibre pairs with; reimplementing
  cluster-radius math by hand isn't worth it against constitution principle 4.
- **Nominatim proxy route**: `app/api/geocode/route.ts` (new), a thin
  server-side proxy for both search (`?q=`) and reverse geocoding
  (`?lat=&lng=`) against `nominatim.openstreetmap.org`. Not called directly
  from the browser, for two reasons: (1) Nominatim's usage policy requires
  a descriptive `User-Agent`/`Referer` identifying the calling application,
  which a browser `fetch` can't set (the browser owns that header); (2) it
  keeps the third-party dependency swappable behind one file if OpenFreeMap
  or Nominatim's terms ever change. `requireAuthor()` gates the search
  variant (only the editor's picker searches); the reverse variant is
  called from both the editor (auto-fill on pin drop) and is otherwise
  unused. Both branches are simple pass-throughs — no caching layer, since
  author-only, occasional use never approaches Nominatim's ~1 req/sec
  guidance.

## 3. Author-side location picker

**`app/(authenticated)/admin/posts/[id]/edit/LocationPicker.tsx`** (new,
client component), rendered inside `EditPostClient.tsx` alongside the
existing Photos section (same pattern as `PhotoManager` — a fully
controlled component, the parent owns `location` state):

- A MapLibre map (~200-320px tall, taller on desktop), a search input
  above it, and a text input for the label below it.
- **Search** debounces (300ms, same pattern as `TimelineControls` from
  007) calls to `/api/geocode?q=`, shows a small result list; picking a
  result both flies the map there AND places the pin directly at that
  result's coordinates, using the result's own `display_name` as the
  label (no extra reverse-geocode round trip — Nominatim already gave us
  the name when it matched the search).
- **Click/drag on the map** places or moves the pin too — the direct-entry
  path, with no search involved.
- **Label auto-fill rule, shared by both paths**: a label is only ever
  auto-filled (from the search result's name, or via reverse geocoding a
  direct click) when the location didn't already have one. Moving an
  existing pin — by dragging it, clicking elsewhere, or picking a new
  search result — always keeps whatever label is currently there,
  written or auto-filled, untouched. Auto-fill only kicks in again once
  the location is removed entirely (back to `null`) and a new one is set
  from scratch. A direct click/drag with no existing label reverse-
  geocodes via `/api/geocode?lat=&lng=`; the label input stays a plain
  editable text field throughout, and typing in it never gets clobbered
  by a later reverse-geocode response arriving after the fact (in-flight
  request token check, same shape as any type-ahead-vs-late-response
  race).
- **A "Remove location" button**, shown only when a pin is set, clears pin
  + label back to the pre-location state.
- Emits `{ latitude, longitude, label } | null` up to `EditPostClient`.

`EditPostClient` passes the current location down as a prop to
`LocationPicker` (initial value from the post row) and up through to
`EditPostForm`, which includes it as three hidden form fields
(`latitude`, `longitude`, `locationLabel`) alongside the existing
title/body fields — one submit, same as how photos already ride along
implicitly (photos save via their own actions already; location is small
enough to just be part of the main save).

## 4. Server Action changes

**`lib/actions/posts.ts`'s `saveOrPublishPost`** gains three more
`formData.get()` reads:

- `latitude`/`longitude` parsed as floats; `locationLabel` as a trimmed
  string.
- **Validation**: either all three are present and well-formed (finite
  latitude in [-90, 90], longitude in [-180, 180], non-empty label after
  trim), or all three are absent/empty — anything else (e.g. lat set, label
  blank) is a form error, same `{ error: string }` return shape
  `saveOrPublishPost` already uses for the title-required case. This is
  the one real edge case here: the client-side picker should never produce
  a mismatched triple, but the action can't trust that (same reasoning
  `AGENTS.md`'s defense-in-depth precedent already applies to auth — never
  trust the client for something the server can cheaply re-verify).
- Written into the `db.update(posts).set({...})` call as
  `latitude, longitude, locationLabel` (null when the author removed the
  location, the parsed/trimmed values otherwise).
- `revalidatePostPaths` (already called) also needs `/map` added to its
  list — a location add/remove/edit changes what the map page renders.

No new Server Action needed — this rides on the existing save/publish
action exactly like title and body do, per spec's "attach a location while
writing or editing it" scenario.

## 5. Map page

**`app/(authenticated)/map/page.tsx`** (new) — a Server Component:

- Queries `posts` for every row where `publishedAt IS NOT NULL AND
  latitude IS NOT NULL`, selecting `id, title, latitude, longitude,
  locationLabel` — same published-only filter every other reader-facing
  post list already applies (`isNotNull(posts.publishedAt)`, precedent in
  `lib/posts.ts`'s `getTimelinePosts`), which is what satisfies spec §5's
  "only show pins the reader is allowed to view" requirement: the query
  itself excludes drafts, no separate authorization check needed since
  this page sits behind the existing password gate like every other
  authenticated route.
- Passes the list to `MapView.tsx` (new client component).

**`components/MapView.tsx`**:

- Initializes MapLibre with the OpenFreeMap style (§2).
- Feeds the post list into `supercluster`, recomputed on `moveend`/`zoom`
  (standard supercluster+MapLibre integration pattern) to get cluster vs.
  individual-pin markers for the current viewport/zoom.
- **On load**: `map.fitBounds()` over every pin's coordinate (spec §5),
  with a fixed padding so edge pins aren't clipped by the viewport edge.
  Single-pin case (a bounding box of zero area) falls back to a fixed
  reasonable zoom level centered on that one point — `fitBounds` on a
  degenerate box either errors or zooms to max, neither of which is the
  right behavior for "one post published so far."
- **Cluster marker click**: zooms in to the cluster's expansion zoom
  (`supercluster.getClusterExpansionZoom`), splitting it apart — spec §5.
- **Individual pin click**: opens a small popup (MapLibre's built-in
  `Popup`) with the post's title, a link to `/posts/{id}`, and a second
  link `https://www.google.com/maps?q={lat},{lng}` with `target="_blank"
  rel="noopener noreferrer"` — spec §5's two actions. Plain URL
  construction, no Google Maps SDK/key involved, consistent with the
  constitution's low-cost principle.

## 6. Inline post-page label

**`app/(authenticated)/posts/[id]/page.tsx`** already fetches the full
post row via `getPostOrNotFound` — `post.locationLabel` is now available
there for free. Passed down to `PostContent.tsx` as a new
`locationLabel: string | null` prop, rendered as a small line ("📍
{label}") near the title/date, only when non-null. No new query, no new
data fetching path.

## 7. Nav entry

**`components/icons.tsx`** gains `MapPinIcon` (used for the popup/inline
label marker glyph, and the mobile nav row) — same small inline-SVG
pattern every other icon in this file already follows.

**`components/SiteNav.tsx`**'s `useNavItems` gets a new entry, `{ href:
"/map", label: "Map", icon: MapPinIcon }`, inserted after Home — visible to
both readers and the author (unlike `/admin`, this isn't author-gated), matching
spec §4's reader-facing scenario.

## 8. Testing

Per constitution principle 5 (targeted testing):

- **Unit (Vitest)**: `tests/unit/location-validation.test.ts` covers the
  triple-or-nothing validation logic from §4 — the one piece of real,
  non-trivial logic this feature adds (out-of-range lat/lng, partial
  triples, whitespace-only label all need to resolve to a rejection, not a
  half-written location).
- **Everything else is manual**: picking a location via search vs. direct
  click, label auto-fill and edit-before-save, removing a location, map
  page clustering/fit-to-bounds/pin-click/cluster-click, the Google Maps
  popup link, the inline post-page label, and the new nav entry on both
  mobile and desktop. None of this is security-critical (the map page's
  only access-control surface — draft posts staying off the map — is
  covered by the same `isNotNull(publishedAt)` filter every other reader
  list already relies on, itself already covered by
  `tests/e2e/post-visibility.spec.ts`), so it doesn't meet the bar for new
  E2E coverage under principle 5.

## 9. Open Questions

- None currently — schema shape, map/geocoding stack, label auto-fill
  flow, clustering, and the Google Maps link were all resolved above and
  reflected back into spec.md.
