# Plan: Multiple Locations per Post

Technical plan for [spec.md](spec.md). Supersedes the schema half of
[008-post-locations/plan.md](../008-post-locations/plan.md) §1, §4, §5 and §6;
everything else in 008's plan (the map/geocoding stack, the nav entry, the
`/api/geocode` proxy) stands unchanged and is not revisited here. See
[constitution.md](../constitution.md) for the cross-cutting principles this
plan is answerable to.

## 1. Schema — a `post_locations` table, and the three `posts` columns go away

008 put the location directly on the `posts` row precisely because a post had
at most one ("no join, no orphan-row cleanup"). That reason is gone, so the
columns go with it:

```ts
// lib/db/schema.ts — new table
export const postLocations = pgTable("post_locations", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: text("post_id")
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" }),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  locationLabel: text("location_label").notNull(),
  position: integer("position").notNull(),
});
```

and `posts.latitude` / `posts.longitude` / `posts.locationLabel` are dropped.

Notes on the shape:

- **All three coordinate/label columns are `notNull` here**, where they were
  nullable on `posts`. 008's "all-or-nothing" invariant (a location is never
  coordinates with a blank name) was enforceable only at the Server Action
  boundary while the fields lived on a row that legitimately had no location;
  as its own row, a location either exists or doesn't, so the DB itself now
  carries that invariant. The Server Action still validates
  (defense-in-depth, §4) — it just no longer has to be the only thing standing
  between the app and a half-written location.
- **`position` mirrors `post_photos.position` exactly** — same `integer`,
  same 0-based per-post ordering, same "read it back with
  `orderBy(asc(position))`" contract. `position = 0` is the primary
  (spec §5). No separate `isPrimary` flag: two sources of truth for "which
  one is first" is exactly the kind of thing that drifts.
- **`onDelete: "cascade"` on `postId`**, same as `post_photos` and `comments`
  — a location has no life of its own outside its post (unlike a `photo`,
  which is deliberately shared and reference-counted). Deleting a post takes
  its locations with it, no app-level cleanup.
- **No cap** on locations per post. The author is the only writer, and the
  form submits what the picker produced.

### Migration (the one genuinely risky step)

`npx drizzle-kit generate` will emit a `CREATE TABLE` plus three
`ALTER TABLE posts DROP COLUMN`s, which would throw away every existing
location. **The generated SQL has to be hand-edited** to carry the data across
between those two halves:

```sql
-- after CREATE TABLE post_locations, before the DROP COLUMNs
INSERT INTO post_locations (post_id, latitude, longitude, location_label, position)
SELECT id, latitude, longitude, location_label, 0
FROM posts
WHERE latitude IS NOT NULL;
```

Hand-editing a generated migration has precedent in this repo (see
`drizzle/` for prior data-carrying migrations) and is the only way to do
this in one atomic step. Verification is a before/after count: the number of
`posts` rows with `latitude IS NOT NULL` before must equal the number of
`post_locations` rows after, and this is checked against the E2E branch
first, then production.

## 2. Reading locations — two helpers in `lib/posts.ts`

Every read site needs one of exactly two things, so there are two functions,
both following `getRepresentativePhotosByPost`'s existing batched shape (one
query for a whole list of posts, no N+1):

```ts
// The full ordered list for one post — the editor and (via the map page) the
// pin list. Ordered by position, so [0] is the primary.
getPostLocations(postId: string): Promise<PostLocation[]>

// Primary only, for a whole list of posts at once — backs the timeline, the
// admin list, and any other place that renders the one text label.
// Implemented as a single `WHERE post_id IN (...) AND position = 0` query
// returning a Map<postId, PostLocation>, mirroring
// getRepresentativePhotosByPost's Map return exactly.
getPrimaryLocationsByPost(postIds: string[]): Promise<Map<string, PostLocation>>
```

`getPrimaryLocationsByPost` keys off `position = 0` rather than "lowest
position present", which is correct as long as writes always renumber from 0
— which §4's replace-all write does, unconditionally.

**`getSavedLocations`** (the editor's reuse shortcut) moves from `posts` to
`post_locations` and drops its `position` filter entirely — spec §5 wants
every location ever pinned, secondary ones included. Dedup by exact
coordinate and the `excludePostId` argument both stay as they are; ordering
becomes `desc(posts.updatedAt)` via a join back to `posts` (the location row
has no timestamp of its own, and doesn't need one — "most recently touched"
is a property of the post).

**`getTimelinePosts` and the admin list** both currently do a bare
`db.select()` and get `locationLabel` for free as part of the row. After the
column drop they each gain a `getPrimaryLocationsByPost(postIds)` call
alongside the `getRepresentativePhotosByPost(postIds)` they already make —
both pages already `Promise.all` a batch of those, so this is one more entry
in an existing array, not a new round trip on the critical path.

**The post page** (`app/(authenticated)/posts/[id]/page.tsx`) already fetches
the post row; it gains a `getPostLocations(id)` call and passes the full
ordered list into `PostContent`'s `locationLabels: string[]` prop (renamed
from the single `locationLabel`) — unlike the timeline/admin list, a post's
own page shows every one of its locations, not just the primary, each
linking to `/map?post=<id>&loc=<position>` so it opens that specific pin.

## 3. Author-side picker — `LocationPicker` goes from one value to a list

`LocationPicker.tsx` keeps its whole mechanism (one MapLibre map, search box
against `/api/geocode?q=`, click/drag to place, reverse-geocode auto-fill
with the in-flight token guard, blue markers for saved locations) and changes
what it holds:

- **Props** become `value: LocationValue[]` / `onChange: (locations:
  LocationValue[]) => void`. `EditPostClient` holds the array instead of the
  single nullable value.
- **One red draggable marker per location**, each carrying its index. Dragging
  marker *i* updates entry *i* in place; the marker array replaces today's
  single `markerRef`.
- **Adding**: a map click, a search-result pick, or a saved-location pick
  **appends** a new location instead of moving the existing pin. This is the
  one behavioral inversion in the component — today every one of those paths
  funnels into `placePin`, which moves the single pin. `placePin` becomes
  `addLocation`, and the "keep an existing label" rule it enforces today
  narrows to the entry being edited: a newly appended location always
  auto-fills its label (search result's `display_name`, or a reverse-geocode
  of the clicked point), and a *drag* of an existing marker keeps that entry's
  label untouched, which is exactly 008's rule applied per-entry.
- **The list UI** below the map replaces today's single label input: one row
  per location with its editable label input, a Remove button, and up/down
  buttons to reorder. Up/down rather than drag-and-drop — `PhotoManager`'s
  reordering precedent notwithstanding, these rows are keyboard- and
  touch-reachable without a drag library, and a post has a handful of
  locations, not dozens. The first row is visually marked as the one shown on
  the post (a small "Shown on the post" tag), which is how spec §5's
  "reorder is how the primary is chosen" is made legible rather than implicit.
- **Empty state** keeps today's copy ("Search for a place or click the map…").

## 4. Writing — repeated form fields, replace-all in one transaction

**Form encoding.** `EditPostForm` today emits three hidden inputs when a
location is set. It now emits three *per location*, in list order:

```tsx
{locations.map((loc, i) => (
  <Fragment key={i}>
    <input type="hidden" name="latitude" value={loc.latitude} />
    <input type="hidden" name="longitude" value={loc.longitude} />
    <input type="hidden" name="locationLabel" value={loc.label} />
  </Fragment>
))}
```

`formData.getAll("latitude")` then returns the values in form order, and the
three arrays are index-aligned because each location's three inputs are
emitted as one adjacent group. Repeated fields rather than a single JSON
hidden field: no parse step, no JSON-shaped validation surface, and the
existing `parseLocationFields` logic generalizes to it almost unchanged.

**`lib/location.ts`** gains `parseLocationList({ latitudes, longitudes,
locationLabels })`, which:

- returns `{ ok: true, locations: [] }` when all three arrays are empty
  (a post with no locations, and also every gallery — same as today, the
  gallery editor simply never emits these fields, so no `kind` branch is
  needed in the action);
- rejects arrays of differing lengths, or any entry failing today's
  per-location checks (finite lat in [-90, 90], finite lng in [-180, 180],
  non-empty trimmed label);
- returns the parsed list in submitted order.

The existing `parseLocationFields` is replaced by this, and
`tests/unit/location-validation.test.ts` is rewritten against it — same cases
as today plus the new list-shaped ones (mismatched array lengths, one bad
entry among several good ones, empty list).

**`saveOrPublishContent`** drops the three `posts` column writes from its
`db.update(...).set({...})` and, after the update succeeds (the existing
zero-rows-matched check for a draft deleted mid-save still guards everything
below it), replaces the post's locations wholesale:

```
rawSql.transaction([
  DELETE FROM post_locations WHERE post_id = $1,
  INSERT INTO post_locations (...) VALUES (...),   -- one per location, position = index
])
```

Replace-all rather than diffing: the form submits the complete, ordered list
every time, so there is no such thing as a partial update here, and a diff
would be more code guarding against a case that can't arise. It runs through
`rawSql.transaction([...])` (the fixed-batch form — Drizzle's
`db.transaction()` throws on `neon-http`, see `lib/db/index.ts`) so a post is
never briefly location-less mid-save, in one round trip. The comment rate
limiter and `lib/actions/subscriptions.ts` are the precedent for this call
shape.

`revalidatePostPaths` already revalidates `/map`; nothing there changes.

## 5. Map page — one pin per location, not per post

**`app/(authenticated)/map/page.tsx`** queries `post_locations` joined to
`posts` instead of `posts` alone:

```ts
.select({ id: posts.id, title: posts.title, latitude, longitude, locationLabel })
.from(postLocations)
.innerJoin(posts, eq(postLocations.postId, posts.id))
.where(isNotNull(posts.publishedAt))
```

The published-only filter stays on `posts` and stays the only access-control
mechanism the page needs (008 plan §5's reasoning is unchanged — drafts can't
appear because the query can't return them). The `as number` narrowing casts
that file carries today are deleted along with the nullable columns; these
columns are `notNull`.

**`components/MapView.tsx`** changes in three narrow places:

- `MapPost` becomes a per-location shape (`postId`, `postTitle`, `latitude`,
  `longitude`, `locationLabel`), and `PointProps` carries `postId`,
  `postTitle` and `locationLabel`. Supercluster is fed one feature per
  location; everything about clustering, expansion zoom, the
  same-exact-coordinate case, and `fitBounds` keeps working unmodified,
  because none of it ever knew or cared that a feature was "a post."
- `buildPopupContent` renders the location label under the post-title link,
  as a `text-subtle text-xs` line with `truncate` (Tailwind's
  `overflow:hidden; text-overflow:ellipsis; white-space:nowrap`) against the
  popup's existing `min-w-[10rem]` plus a `max-w` — so a long label like
  "Emukae Junior High School, Emukae, Nagasaki" ellipsizes on one line
  instead of widening or wrapping the popup (spec §5), with the full string
  set as the element's `title` for hover. `textContent`, not `innerHTML`,
  same as the post title already does.
- The `openPostId` deep link resolves to a specific location by position —
  `posts.find(p => p.postId === openPostId && p.position === openLocationPosition)`,
  falling back to the primary (`position === 0`) if that exact position
  doesn't exist (a stale link to a since-removed location) — which means the
  query in §5 also selects `postLocations.position` for this purpose.
  `openLocationPosition` defaults to 0, so the timeline/admin's plain
  `/map?post=<id>` links (no `loc` param) behave exactly as before;
  `PostContent`'s per-location links (§2) pass `loc=<position>` explicitly.
  Falling back to "first match in the list" would depend on query ordering
  that nothing guarantees.

The same-coordinate popup case gets slightly richer for free: two locations
of the *same* post pinned at the identical point list that post twice.
A label already shown once in a given popup isn't repeated under every
other post that happens to share it (e.g. several posts all pinned at the
same restaurant) — all the post-title links render first, then the
deduped label(s) after all of them.

## 6. What deliberately does not change

- The home timeline card and the admin list row keep rendering exactly one
  `📍 {label}` — only where that string is *sourced* from changes (§2).
  `PostContent.tsx` is the one reader-facing place that now shows every
  location instead of just the primary (§2).
- The gallery editor still renders no picker and emits no location fields.
- `app/api/geocode/route.ts`, the nav entry, the MapLibre/OpenFreeMap/
  Nominatim stack, and `lib/maplibre-worker-config.ts` are untouched.

## 7. Testing

Per constitution principle 5 (targeted testing):

- **Unit (Vitest)**: `tests/unit/location-validation.test.ts`, rewritten
  against `parseLocationList` — the list-shaped validation is the only real
  new logic, and it's the boundary the server can't trust the client on.
- **Migration**: before/after row counts on the E2E Neon branch first
  (`SELECT count(*) FROM posts WHERE latitude IS NOT NULL` vs.
  `SELECT count(*) FROM post_locations`), then the same check on production
  after applying.
- **Manual, via `scripts/run-e2e-dev.sh`** (real browser against the
  throwaway branch): add three locations to a post by all three paths
  (click, search, reuse), reorder them, confirm the post page/timeline/admin
  list follow the first one, remove the primary and confirm the next is
  promoted, and check the map for three pins with correct popups including a
  deliberately long label. The existing Playwright suite covers no
  location-specific path, so nothing there needs updating beyond staying
  green.
