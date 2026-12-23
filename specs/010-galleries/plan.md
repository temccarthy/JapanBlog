# Plan: Galleries

Technical plan for [spec.md](spec.md). See [constitution.md](../constitution.md)
for the cross-cutting principles this plan is answerable to. Resolves all
three of spec.md §9's open questions inline below (§1, §6, §2 respectively).

## 1. Schema

### 1a. `kind` discriminator on `posts`

```ts
// lib/db/schema.ts, on posts
kind: text("kind").notNull().default("post"), // 'post' | 'gallery'
```

Checked every existing column against spec §9's scope-creep worry
(post-only fields leaking onto galleries) — nothing needs to change:
`body` is already `NOT NULL DEFAULT ""` (a gallery with no description
just gets `""`), `latitude`/`longitude`/`locationLabel` are already
nullable (a gallery's edit form simply never renders `LocationPicker`, so
those columns stay null by construction, no validation needed), and
`skipNotification`/`publishedAt`/`notifiedAt` are meaningful for both
kinds as-is. **No new nullable/conditional columns.**

`body` is also reused as the gallery's description (spec §7's optional
description) rather than adding a column — rendered through the same
`SanitizedMarkdown` path a post's body already goes through. One field,
one rendering path, for both kinds.

### 1b. Photos become shared-by-reference — one join table, not two

The spec's Key Entities section (§7) names a separate "Gallery Photo"
entity for the Gallery↔Photo link. But a Gallery *is* a `posts` row
(kind='gallery') — so a single join table keyed on `posts.id` already
covers both a post's photos and a gallery's photos, with no kind-specific
branching anywhere in the join logic. Introducing a second `gallery_photos`
table would just be two copies of the same code path, which is exactly what
the constitution's reuse principle (and spec §6's "not reimplemented in
parallel") argues against. So:

```ts
export const photos = pgTable("photos", {
  id: uuid("id").primaryKey().defaultRandom(),
  blobUrl: text("blob_url").notNull(),
  thumbUrl: text("thumb_url"),
  // SHA-256 of the original uploaded file's bytes, hex-encoded — see §2.
  // Nullable only during the migration window (§3); NOT NULL + UNIQUE
  // once backfilled.
  contentHash: text("content_hash").unique(),
});

export const postPhotos = pgTable("post_photos", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: text("post_id")
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" }),
  // No onDelete cascade here — a Photo outliving any one post/gallery is
  // the whole point (spec §7). Cleanup is reference-counted app code, §4.
  photoId: uuid("photo_id")
    .notNull()
    .references(() => photos.id),
  position: integer("position").notNull(),
});
```

(`postId` here means "a row in `posts`," post or gallery alike — same as
every other table that already references `posts.id` today, e.g.
`comments`.) A unique constraint on `(postId, photoId)` isn't added: the
spec doesn't forbid the same photo appearing twice in one post/gallery,
and nothing today enforces that either.

`photos.postId`/`photos.position` are dropped once the migration (§3)
backfills `post_photos` from them.

## 2. Upload-time dedup via content hash

Per spec §5's "detect, at upload time, when a freshly-uploaded file is
byte-identical to a photo already stored... and silently reuse the
existing photo/blob":

- **Hash the original file, not the re-encoded output.** `PhotoManager`'s
  `reEncodePhoto` runs through a `<canvas>`, and canvas JPEG encoding
  isn't guaranteed byte-identical across browsers/engines for the same
  source image — hashing that output would make dedup flaky. Instead, the
  hash is computed client-side from the raw selected `File`, before
  encoding: `crypto.subtle.digest("SHA-256", await file.arrayBuffer())`,
  hex-encoded.
- **New Server Action**, `lib/actions/photos.ts`'s `findPhotoByHash(hash:
  string)` — `requireAuthor()`, then a plain `SELECT ... WHERE content_hash
  = $1`. Returns the existing photo row or `null`.
- **New Server Action**, `attachExistingPhoto(postId: string, photoId:
  string)` — `requireAuthor()`, inserts one `post_photos` row at the next
  position (same `COALESCE(MAX(position), -1) + 1` subquery `insertPhoto`
  already uses, scoped to `postId`). No blob upload, no `photos` insert.
- **`PhotoManager`'s `runJob`** (generalized, §6) gains a step before
  `reEncodePhoto`: hash the file, call `findPhotoByHash`. A hit skips
  straight to `attachExistingPhoto` and marks the job done — no encode, no
  upload, no new blob. A miss proceeds through the existing
  encode → upload → `insertPhoto` path exactly as today, with `insertPhoto`
  now also taking the computed hash to store on the new `photos` row.
- **Race**: two near-simultaneous uploads of the same new file (two tabs)
  can both miss the `findPhotoByHash` check before either has inserted.
  Closed the same way `photos.position`'s race is already closed in this
  codebase — not by re-checking harder client-side, but by a DB constraint:
  `contentHash` is `UNIQUE`, and `insertPhoto` catches a unique-violation
  on that column, re-selects the row that won, and falls back to
  `attachExistingPhoto` for it instead of surfacing an error.
- **No author-facing prompt** (spec §5) — this is all silent; the author
  just sees the photo appear, whether it was freshly stored or reused.

## 3. Migration for existing `photos` rows

Two-step, because `contentHash` can't be computed from the DB alone — the
file bytes live in Blob storage, not Postgres.

1. **Schema migration** (`npx drizzle-kit generate`, same flow as every
   prior change here): add `kind` to `posts` (default `'post'`, so every
   existing row backfills for free); add nullable `content_hash` to
   `photos`; create `post_photos`; backfill it 1:1 from every existing
   `photos.postId`/`photos.position` (`INSERT INTO post_photos (post_id,
   photo_id, position) SELECT post_id, id, position FROM photos`) — purely
   mechanical, no app code needed for this half.
2. **One-off script**, `scripts/backfill-photo-hashes.ts`: iterate every
   `photos` row, `fetch(blobUrl)` its bytes, hash them. If the hash
   collides with a photo already processed in this run (the author reused
   the exact same file across two posts before this feature existed to
   dedup it), collapse them — repoint every `post_photos` row at the
   earlier photo's id, delete the later `photos` row and its blob(s).
   Otherwise just set `contentHash`. Only after this completes cleanly does
   a follow-up migration make `content_hash NOT NULL` and drop
   `photos.post_id`/`photos.position`.

This script only reads public-ish Blob URLs and the app's own DB — no
secrets — so I can write it and dry-run it (report what it *would* collapse
without writing anything) myself. Running it for real against production
data is something we do together, since it rewrites every existing post's
photos.

## 4. Reference-counted deletion

Postgres cascade can delete `post_photos` rows automatically when a
post/gallery row is deleted, but it can't decide "is this photo now
orphaned, should the blob go too" — that needs app code, consistent with
this codebase's existing style of enforcing invariants at the Server Action
boundary rather than DB triggers (see the threading/location comments in
`schema.ts`).

**New**, `lib/actions/photo-refs.ts`:

```ts
// Called after the post_photos row(s) for some photoIds have already been
// removed (by cascade or explicitly) — deletes any of them that now have
// zero remaining post_photos references, DB row and blob(s) both.
export async function derefPhotos(photoIds: string[]) { ... }
```

- `deletePost`/`deleteGallery` (§5): select `photoId`s via `post_photos`
  before deleting the post row, delete the row (cascades its
  `post_photos` rows), then `derefPhotos(photoIds)` — same shape
  `deletePost` already has today for blob cleanup, just with an orphan
  check inserted before the blob `del()` calls.
- `deletePhoto` (the per-photo "✕" in `PhotoManager`) changes from
  deleting the `photos` row directly to deleting its one `post_photos`
  row (`postId` + `photoId`), then `derefPhotos([photoId])` — removing a
  photo from *this* post/gallery only actually deletes the underlying
  photo if nothing else still references it (spec §5).
- `reorderPhotos` moves from updating `photos.position` to updating
  `post_photos.position`, scoped by `postId` — otherwise unchanged.

## 5. Server Actions — one kind-aware core, thin per-kind wrappers

Per spec §6's explicit call-out that comments/notifications must be reused
rather than duplicated, and because `createDraftPost`/`saveOrPublishPost`/
`publishPost`/`deletePost` are *already* kind-agnostic except for two
things (which admin route to redirect into, and which notification email
template to send), the core logic moves into a new shared file rather than
being copy-pasted into a parallel `galleries.ts`:

**New**, `lib/actions/content.ts`:

- `createDraftContent(kind: "post" | "gallery")` — inserts `{ title: "",
  kind }`, redirects into `/admin/posts/{id}/edit` regardless of kind
  (§6 — one edit route for both).
- `saveOrPublishContent(kind, id, prevState, formData)` — identical body to
  today's `saveOrPublishPost`. Location fields (`latitude`/`longitude`/
  `locationLabel`) don't need a kind branch: a gallery's edit form simply
  never renders `LocationPicker` or emits those hidden fields, so
  `parseLocationFields` sees them absent and resolves to `location: null`
  the same way it already does for any post with no location set. No new
  code path.
- `publishContent(kind, id)` — identical to today's `publishPost`, kind is
  only used for building the notification/redirect URL.
- `deleteContent(kind, id)` — today's `deletePost` plus the `derefPhotos`
  step from §4; redirects to `/admin` either way (the admin list shows
  both kinds, §7).
- `revalidateContentPaths(id, kind)` — today's `revalidatePostPaths`, plus
  `/galleries` and `/galleries/{id}` when `kind === "gallery"` (and skips
  `/map` for galleries, since they never have a location).
- `claimNotificationAndSend(id, kind)` — today's function, unchanged logic
  (the atomic `notifiedAt` claim is identical either way), just calls
  `notifyPostPublished` or `notifyGalleryPublished` (§8) based on `kind`.

**`lib/actions/posts.ts`** keeps its existing exported names
(`createDraftPost`, `saveOrPublishPost`, `publishPost`, `deletePost`) as
one-line wrappers calling into `content.ts` with `kind: "post"` — every
existing call site (forms, buttons) is untouched.

**New**, `lib/actions/galleries.ts`: `createDraftGallery`,
`saveOrPublishGallery`, `publishGallery`, `deleteGallery` — the same
wrapper shape, `kind: "gallery"`.

**`lib/actions/photos.ts`** gains `findPhotoByHash`, `attachExistingPhoto`
(§2), and a new `getPostsWithPhotosForPicker()` (§6) — `insertPhoto`,
`reorderPhotos`, `deletePhoto` are updated in place per §4, no signature
changes at their call sites beyond what `PhotoManager`'s generalization
(§6) already needs.

## 6. Author-side editing

**Edit route stays singular**: `/admin/posts/[id]/edit/page.tsx` fetches
the row (now possibly `kind: "gallery"`) and passes `kind` down through
`EditPostClient`, which branches display, not structure:

- **Gallery**: no "Body" markdown field (title + description only — reuse
  the same textarea, just relabeled "Description" and without the
  photo-link-insertion helper text, since a gallery has no long-form body
  to link photos *into*), no Location section.
- **Post**: unchanged from today.
- **Photos section**: present for both, and gains a second control for
  galleries — a "Pull from an existing post" button opening
  **`PhotoPicker.tsx`** (new):
  - Fetches via `getPostsWithPhotosForPicker()` — every post (published or
    draft, per spec §5's scenario), each with its full photo list
    (`thumbUrl`/`blobUrl`), one batched query (same non-N+1 shape as
    `getRepresentativePhotosByPost`, just returning every photo per post
    instead of one representative).
  - Renders a thumbnail grid grouped by post (post title + date as a
    section header, its photos as a tappable thumbnail strip beneath) —
    resolved in favor of thumbnails over a bare title+date list (spec §9):
    this is a photo-focused, mobile-first site, and picking photos by
    title alone is the wrong tool for a visual-recall task.
  - Multi-select (tap to toggle, same interaction weight as `PhotoManager`'s
    existing delete/link buttons), confirm calls `attachExistingPhoto` once
    per selected photo (queued through the same `mutationQueueRef`
    serialization `PhotoManager` already uses for position-race safety).

`PhotoManager` itself is generalized minimally: it already takes `postId`
as a plain string prop, which works unchanged for a gallery's id (same
`posts.id` space). Its internals gain the hash-check step (§2); nothing
else about its upload/reorder/delete flow changes.

## 7. Admin list

**`app/(authenticated)/admin/page.tsx`** gains a kind filter — two tabs
("Posts" / "Galleries") above the existing list, backed by a `?kind=`
search param (default `post`, matching what authors open this page for
most often). The query gains `.where(eq(posts.kind, kind))`; everything
else (draft-first ordering, publish/delete row actions, photo thumbnail,
comment count) is unchanged and works identically for either kind, since
none of it inspects post-only fields. `NewPostButton` is generalized to
accept a `kind` prop (defaulting to `"post"`), driving which `create*`
action its `<form>` submits to and its label ("New post" / "New gallery");
the admin page renders one instance per active tab.

## 8. Reader-facing browsing

- **Nav**: `SiteNav.tsx`'s `useNavItems` gains `{ href: "/galleries",
  label: "Galleries", icon: ImageIcon }` (reusing the existing `ImageIcon`
  — already used elsewhere in this codebase for photo-related UI, no new
  icon needed), inserted after Home per spec §5.
- **`app/(authenticated)/galleries/page.tsx`** (new) — a Server Component
  listing every `kind = 'gallery' AND publishedAt IS NOT NULL` row, newest
  first (same `isNotNull(publishedAt)` reader-visibility filter every
  other public list already uses), each with its representative photo via
  the existing `getRepresentativePhotosByPost` (kind-agnostic already).
  Card grid, reusing the same card component the home timeline's post grid
  uses where its props allow.
- **`app/(authenticated)/galleries/[id]/page.tsx`** (new) — mirrors
  `posts/[id]/page.tsx` almost exactly (draft-vs-author 404 check, fetch
  photos + comments) but renders the gallery's `body` as its description
  instead of a full post body, and passes `locationLabel: null` into
  `PostContent` (§6's reused component, unchanged — it already takes
  `photos`/`title`/`comments`/etc. as plain props, nothing post-specific
  about it beyond the prop values passed in). `PostContent`'s "Edit" link
  and `Comments` both already work unmodified, since they only need
  `postId` (here, the gallery's `posts.id`) and don't care about `kind`.

## 9. Comments & notifications

**Correction (024-architecture-deepening-2, Part A):** this section
originally claimed the notification bell needed no changes for galleries.
That was wrong. Reading and grouping replies did work unmodified, but the
bell's links, the reply digest's and the weekly digest's were hardcoded to
`/posts/{id}`, which 404s for a gallery. All of them now go through
`publicPath(kind, id)`, and the functions named below have moved to
`lib/content-emails.ts` and `lib/send-content-emails.ts`.

Checked every touch point in `lib/actions/comments.ts` and
`lib/notifications.ts` (`comments.postId`, `getCommentCountsByPost`,
`getUnreadCommentThreads`, the anti-spam `comment_attempts` table): all of
them key purely off `posts.id` / `comments.postId`, with no kind check
anywhere. A gallery's comments, replies, moderation, and the author's
unread-comment bell all work today, unmodified, the moment a `posts` row
with `kind: "gallery"` exists. The one real change is `notifications.ts`:

- **`notifyPostPublished`** gets a sibling, `notifyGalleryPublished(id)` —
  same shape (fetch title/body, immediate-frequency confirmed
  subscribers, representative photo, `sendBatch`), except the link is
  `/galleries/{id}` not `/posts/{id}`, and there's no meaningful
  "excerpt" to pull from a gallery's short description the way
  `excerptFromMarkdown` does for a full post body — the email uses the
  description as-is (already short by construction, per spec §7) with no
  truncation helper.
- **`CommentNotificationEmail`'s `commentUrl`** (built in
  `lib/actions/comments.ts`'s `createComment`) needs the same `/posts/`
  vs `/galleries/` branch — `createComment` already loads the `posts` row
  by `postId` for its title/publishedAt check, so reading `kind` off that
  same row costs nothing extra.

## 10. Testing

Per constitution principle 5 (targeted testing):

- **Unit (Vitest)**: `tests/unit/content-hash-dedup.test.ts` — the one
  genuinely new piece of non-trivial logic (§2's hash-then-attach-or-
  insert branching and the unique-violation fallback), plus
  `tests/unit/deref-photos.test.ts` for §4's reference-counting logic
  (a photo referenced twice keeps its blob after one reference is
  removed; zero references deletes it).
- **E2E (Playwright)**: gallery creation → publish → comment →
  subscriber-notification is a security/data-integrity-adjacent path
  (draft visibility, the password gate) the same way post publishing
  already has coverage — extend the existing post-visibility spec (or add
  a sibling `tests/e2e/gallery-visibility.spec.ts`) to cover an
  unpublished gallery 404ing for a reader, same as an unpublished post.
- **Everything else manual**: the photo picker (thumbnail grid, multi-
  select, grouped-by-post), upload-time dedup (re-upload the same file,
  confirm no duplicate blob/row), pulling photos from both a draft and a
  published post, mixing fresh uploads with pulled photos in one gallery,
  deleting a gallery whose photos are also on a live post (confirm the
  post's photos survive), deleting the last reference to a shared photo
  (confirm the blob actually goes), and the admin Posts/Galleries tabs.

## 11. Migration script authoring/running split

Per this repo's standing convention: I write and dry-run
`scripts/backfill-photo-hashes.ts` (§3) myself — it only reads Blob URLs
and the DB, no secrets involved. The real run against production data
happens with you watching, since it rewrites every existing post's photo
rows; same split for the two `drizzle-kit`-generated migrations, which
apply the same way every prior schema change in this codebase already has.

## 12. Open Questions

- None remaining — all three from spec.md §9 are resolved above (§1: no
  schema conflict exists today; §6: reference-counted app-level dereference
  on delete; §2: thumbnail-grid picker, grouped by post) and will be
  reflected back into spec.md.
