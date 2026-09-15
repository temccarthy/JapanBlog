# Tasks: Multiple Locations per Post

Derived from [plan.md](plan.md) and [spec.md](spec.md). `[P]` marks tasks
that touch disjoint files and can be done in any order relative to other `[P]`
tasks in the same phase — everything else is sequential as listed.

## Phase 1: Schema + migration

- [ ] T001 `lib/db/schema.ts` — add the `postLocations` table (`postId` with
      `onDelete: "cascade"`, `latitude`/`longitude`/`locationLabel` all
      `notNull`, `position` integer) and remove `latitude`/`longitude`/
      `locationLabel` from `posts` (plan §1).
- [ ] T002 `npx drizzle-kit generate`, then **hand-edit the generated SQL** to
      insert the `INSERT INTO post_locations … SELECT … FROM posts WHERE
      latitude IS NOT NULL` data carry-over between the `CREATE TABLE` and the
      `DROP COLUMN`s (plan §1). Nothing is applied yet.
- [ ] T003 Apply to the E2E branch and verify the before/after counts match
      (plan §1, §7). Production is applied at T016, not here.

## Phase 2: Read path

Depends on Phase 1.

- [ ] T004 `lib/posts.ts` — add `getPostLocations(postId)` (ordered by
      `position`) and `getPrimaryLocationsByPost(postIds)` (batched,
      `position = 0`, returns a `Map`, same shape as
      `getRepresentativePhotosByPost`) (plan §2).
- [ ] T005 `lib/posts.ts` — repoint `getSavedLocations` at `post_locations`,
      dropping the position filter (every location ever pinned), keeping the
      coordinate dedup, `excludePostId`, and `desc(posts.updatedAt)` ordering
      via a join back to `posts` (plan §2).
- [ ] T006 [P] `app/(authenticated)/posts/[id]/page.tsx` — call
      `getPostLocations(id)` and pass `locations[0]?.locationLabel ?? null`
      into `PostContent`'s unchanged `locationLabel` prop (plan §2).
- [ ] T007 [P] `app/(authenticated)/page.tsx` — add
      `getPrimaryLocationsByPost` to the existing `Promise.all` and read the
      label from the map instead of the post row (plan §2).
- [ ] T008 [P] `app/(authenticated)/admin/page.tsx` — same change against its
      own `Promise.all` (plan §2).

## Phase 3: Write path

Depends on Phase 1. Independent of Phase 2.

- [ ] T009 `lib/location.ts` — replace `parseLocationFields` with
      `parseLocationList`: empty-is-valid, rejects mismatched array lengths,
      per-entry range/label validation, returns the list in submitted order
      (plan §4).
- [ ] T010 `tests/unit/location-validation.test.ts` — rewrite against
      `parseLocationList`, keeping today's per-entry cases and adding the
      list-shaped ones (plan §7).
- [ ] T011 `lib/actions/content.ts`'s `saveOrPublishContent` — read the three
      repeated fields with `formData.getAll`, validate via
      `parseLocationList`, drop the three column writes from the `posts`
      update, and replace the post's locations wholesale via
      `rawSql.transaction([DELETE …, INSERT … ])` after the existing
      zero-rows-matched check (plan §4).

## Phase 4: Editor UI

Depends on Phase 3 (the fields it emits) and Phase 2 (the data it loads).

- [ ] T012 `LocationPicker.tsx` — props become `LocationValue[]` /
      `onChange(list)`; one draggable marker per location; map click, search
      pick, and saved-location pick all **append** with auto-filled label,
      while dragging an existing marker keeps that entry's label; list UI
      below the map with per-row label input, Remove, and up/down reorder;
      first row tagged as the one shown on the post (plan §3).
- [ ] T013 `EditPostClient.tsx` — hold the array (initial value from
      `getPostLocations` via the edit page's props) and pass it through to
      both `LocationPicker` and `EditPostForm` (plan §3).
- [ ] T014 `EditPostForm.tsx` — emit the three hidden fields per location, in
      list order (plan §4); `app/(authenticated)/admin/posts/[id]/edit/
      page.tsx` passes the loaded location list down in place of the three
      scalar props.

## Phase 5: Map

Depends on Phase 1. Independent of Phases 3–4.

- [ ] T015 `app/(authenticated)/map/page.tsx` — query `post_locations`
      inner-joined to `posts`, keeping the `isNotNull(posts.publishedAt)`
      filter, selecting `position` for the deep-link case, and dropping the
      now-unneeded `as number` casts (plan §5).
- [ ] T016 `components/MapView.tsx` — per-location `MapPost`/`PointProps`;
      popup renders the truncated, `title`-tooltipped location label under the
      post-title link; `openPostId` resolves to the post's `position = 0`
      location (plan §5).

## Phase 6: Verify + ship

- [ ] T017 `npm test`, `npm run lint`, `npm run build` all green.
- [ ] T018 Manual pass in a real browser against `scripts/run-e2e-dev.sh`:
      the full add/reorder/remove/promote cycle plus the map's pins and
      popups, including a deliberately long label (plan §7).
- [ ] T019 `npm run test:e2e` still green (no location-specific specs exist;
      this is a regression check).
- [ ] T020 Apply the migration to production and re-verify the row counts
      (plan §1). Bump `package.json`'s version (minor — a whole feature).
