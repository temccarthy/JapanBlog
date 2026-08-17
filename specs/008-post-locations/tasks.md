# Tasks: Post Locations & Map

Derived from [plan.md](plan.md) and [spec.md](spec.md). `[P]` marks tasks
that touch disjoint files and can be done in any order relative to other `[P]`
tasks in the same phase — everything else is sequential as listed.

## Phase 1: Schema

- [ ] T001 `lib/db/schema.ts` — add `latitude`/`longitude`
      (`doublePrecision`, nullable) and `locationLabel` (`text`, nullable)
      to `posts` (plan §1).
- [ ] T002 Generate + apply the migration (`npx drizzle-kit generate`, then
      apply per this repo's usual flow).

## Phase 2: Map/geocoding stack

Depends on nothing else; can start in parallel with Phase 1.

- [ ] T003 [P] Add `maplibre-gl` and `supercluster` dependencies (plan §2).
- [ ] T004 [P] `app/api/geocode/route.ts` — server-side proxy to
      `nominatim.openstreetmap.org`: `?q=` (forward search, `requireAuthor()`
      gated) and `?lat=&lng=` (reverse geocode), setting a descriptive
      `User-Agent` on the outbound request, plain pass-through of the JSON
      response (plan §2).

## Phase 3: Author-side location picker

Depends on Phase 2 (calls the geocode route) and Phase 1 (the fields it
writes).

- [ ] T005 `app/(authenticated)/admin/posts/[id]/edit/LocationPicker.tsx` —
      MapLibre map + search input + label text input. Search debounces
      (300ms) calls to `/api/geocode?q=` and only pans/zooms the map on
      pick; clicking/dragging the map is what actually places the pin.
      Every pin placement calls `/api/geocode?lat=&lng=` and fills the
      label field, editable afterward without being clobbered by a
      late-arriving reverse-geocode response (in-flight request token).
      "Remove location" button clears pin + label. Emits `{ latitude,
      longitude, label } | null` up (plan §3).
- [ ] T006 `EditPostClient.tsx` — hold `location` state (initial value from
      the post row), render `LocationPicker` alongside the Photos section,
      pass current location down to `EditPostForm` (plan §3).
- [ ] T007 `EditPostForm` — three hidden fields (`latitude`, `longitude`,
      `locationLabel`) submitted alongside title/body in the existing form
      (plan §3).

## Phase 4: Server Action

Depends on Phase 1 (columns) and Phase 3 (the fields it reads).

- [ ] T008 `lib/actions/posts.ts`'s `saveOrPublishPost` — parse
      `latitude`/`longitude`/`locationLabel` from `formData`; validate
      all-three-or-none (finite lat in [-90,90], finite lng in [-180,180],
      non-empty trimmed label), returning the existing `{ error }` shape on
      a mismatched triple; write parsed values (or `null`s) into the
      `db.update(posts)` call; add `/map` to `revalidatePostPaths` (plan §4).

## Phase 5: Map page

Depends on Phase 1 (columns) and Phase 2 (map stack). Independent of
Phases 3–4's editor work.

- [ ] T009 [P] `components/icons.tsx` — add `MapPinIcon` (plan §7).
- [ ] T010 `components/MapView.tsx` — client component: MapLibre init with
      the OpenFreeMap style, `supercluster` fed from the post list and
      recomputed on `moveend`/`zoom`, `fitBounds` over all pins on load
      (single-pin fallback to a fixed zoom), cluster-click zooms to the
      cluster's expansion zoom, pin-click opens a popup with the post title,
      a link to `/posts/{id}`, and a `https://www.google.com/maps?q={lat},{lng}`
      link (`target="_blank" rel="noopener noreferrer"`) (plan §5).
- [ ] T011 `app/(authenticated)/map/page.tsx` — Server Component query:
      `posts` where `publishedAt IS NOT NULL AND latitude IS NOT NULL`,
      selecting `id, title, latitude, longitude, locationLabel`; renders
      `<MapView>` (plan §5).

## Phase 6: Inline post label + nav

Depends on Phase 1 (columns). Independent of Phases 3–5.

- [ ] T012 [P] `app/(authenticated)/posts/[id]/page.tsx` +
      `PostContent.tsx` — pass `post.locationLabel` down as a new prop,
      render "📍 {label}" near the title/date only when non-null (plan §6).
- [ ] T013 [P] `components/SiteNav.tsx` — add `{ href: "/map", label:
      "Map", icon: MapPinIcon }` to `useNavItems`, after Home, visible to
      both roles (plan §7).

## Phase 7: Testing

- [ ] T014 [P] `tests/unit/location-validation.test.ts` — unit tests for
      the triple-or-nothing validation from T008: out-of-range lat/lng,
      partial triples (lat set but label blank, etc.), whitespace-only
      label, all-absent (valid "no location") case (plan §8).
- [ ] T015 Manual pass: search-then-click-to-place flow, direct click
      without search, label auto-fill on both paths, editing the label
      before/after auto-fill lands, removing a location, map page
      clustering + fit-to-bounds + pin-click + cluster-click, the Google
      Maps popup link, the inline post-page label showing/not-showing, and
      the new Map nav entry on both mobile and desktop (plan §8).
