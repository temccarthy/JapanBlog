# Plan: Pinned Galleries and Pulling from Galleries

## 1. Schema
Add `pinnedAt timestamptz` (nullable) to `posts`. One additive migration,
applied to the E2E branch here and to prod by the human.

## 2. Ordering
`getTimelinePosts` adds `pinnedAt DESC NULLS LAST` ahead of the existing sort
keys when `kind = "gallery"`. Pinned rows are the first rows of the whole
result, so paging stays deterministic and no second query is needed. Posts
never have a pin, so their ordering is unchanged. Pins lead under the
"oldest first" sort too: a pin means "show this first", whatever the order.

## 3. Actions
`pinContent` / `unpinContent` in `lib/actions/content.ts`, exposed as
`pinGallery` / `unpinGallery`. Both `requireAuthor()`. Pin only updates a
published gallery (`WHERE kind = 'gallery' AND published_at IS NOT NULL`).
`unpublishContent` also clears `pinnedAt`. All revalidate via
`revalidateContentPaths`.

## 4. UI
- `PinBadge` component: a pin icon and a "Pinned" label in a brand-colored
  pill at the card's top left, plus a brand ring on the card image. Used by `/galleries`.
- Admin list: a "Pin gallery" / "Unpin gallery" item in the row overflow menu
  for published galleries, and a small pin marker in the row subtitle when
  pinned.

## 5. Picker
`getPostsWithPhotosForPicker(excludeId)` drops the `kind = 'post'` filter and
returns `kind` per entry, skipping the item being edited. `MediaManager`
renders the picker for posts as well as galleries. `PhotoPicker`
shows a "Gallery" tag on gallery entries and its labels read "post or
gallery". `fetchPostsForPicker` takes the id from `MediaManager`.

Duplicate guard: `post_media` has no `(post_id, photo_id)` uniqueness and no
constraint is added. `attachExistingPhoto` skips the insert when the photo is
already attached to that post and returns the existing attachment, which
`MediaManager` ignores if it already holds that id. `PhotoPicker` gets the
attached photo ids from `MediaManager` and shows those photos as disabled
("Added"). The same photo under several source entries is one selection.

## 6. Verification
Manual in a browser against the E2E branch (script `scripts/run-e2e-dev.sh`):
pin, unpin, two pins, unpublish/republish, picker from a gallery. Lint, type
check and unit tests must pass. E2E: `tests/e2e/gallery-pinning.spec.ts`
covers pin order, reader view, unpin, and the picker offering other galleries'
photos but not its own.
