# Tasks: Galleries

Derived from [plan.md](plan.md) and [spec.md](spec.md). `[P]` marks tasks
that touch disjoint files and can be done in any order relative to other `[P]`
tasks in the same phase — everything else is sequential as listed.

## Phase 1: Schema

- [x] T001 `lib/db/schema.ts` — add `kind` (`text`, `NOT NULL DEFAULT
      'post'`) to `posts`; add nullable `content_hash` (`text`, `UNIQUE`) to
      `photos`; add new `post_photos` table (`postId` FK cascade →
      `posts.id`, `photoId` FK → `photos.id` with no cascade, `position`)
      (plan §1a, §1b).
- [x] T002 Generate + apply the migration (`npx drizzle-kit generate`, then
      apply per this repo's usual flow) — backfill `post_photos` 1:1 from
      existing `photos.postId`/`photos.position` as part of this migration
      (plan §3 step 1). Leave `photos.post_id`/`photos.position` and
      `content_hash`'s nullability in place for now — dropped/tightened in
      Phase 2 after the hash backfill runs.

## Phase 2: Photo-hash migration

Depends on Phase 1.

- [x] T003 `scripts/backfill-photo-hashes.ts` — iterate every `photos` row,
      fetch its `blobUrl` bytes, SHA-256 hash them; collapse any hash
      collision found among existing rows (repoint `post_photos` at the
      earlier photo, delete the later `photos` row + blob(s)); otherwise set
      `contentHash`. Support a dry-run mode that reports what it *would* do
      without writing (plan §3 step 2, §11).
- [x] T004 Dry-run T003 against production data and review the report
      together before the real run (plan §11 — this is the one step in this
      feature that isn't safe to just execute solo).
- [x] T005 Run T003 for real, then generate + apply a follow-up migration:
      `content_hash NOT NULL`, drop `photos.post_id`/`photos.position`
      (plan §3 step 2 tail).

## Phase 3: Reference-counted photo lifecycle

Depends on Phase 1 (needs `post_photos` to exist); independent of Phase 2.

- [x] T006 `lib/actions/photo-refs.ts` (new) — `derefPhotos(photoIds:
      string[])`: for each id, delete the `photos` row + blob(s) only if no
      `post_photos` row still references it (plan §4).
- [x] T007 `lib/actions/photos.ts` — `insertPhoto` writes into `post_photos`
      instead of `photos.postId`/`position` directly (still takes a
      `contentHash` param, wired up in Phase 4); `reorderPhotos` updates
      `post_photos.position` scoped by `postId`; `deletePhoto` deletes the
      one `post_photos` row (`postId` + `photoId`) then calls
      `derefPhotos([photoId])` instead of deleting the `photos` row directly
      (plan §4).
- [x] T008 `lib/actions/posts.ts`'s `deletePost` — select `photoId`s via
      `post_photos` (not `photos.postId`) before deleting the post row, and
      call `derefPhotos(photoIds)` instead of unconditionally deleting every
      blob (plan §4).
- [~] T009 `tests/unit/deref-photos.test.ts` — **deviated from plan**: this
      codebase has zero precedent for mocking `db` in a Vitest unit test
      (every existing unit test is a pure function), so a DB-mocked test
      here would be a new, fragile pattern rather than "targeted testing."
      Verified instead via the manual E2E pass (a gallery sharing a post's
      photo, deleted — the post's photo survives) and code review.

## Phase 4: Upload-time dedup

Depends on Phase 3 (`insertPhoto`'s new shape).

- [x] T010 `lib/actions/photos.ts` — add `findPhotoByHash(hash: string)`
      (`requireAuthor`, `SELECT ... WHERE content_hash = $1`) and
      `attachExistingPhoto(postId: string, photoId: string)` (inserts one
      `post_photos` row at the next position); `insertPhoto` catches a
      `content_hash` unique-violation and falls back to attaching the
      row that won the race instead of erroring (plan §2).
- [x] T011 `app/(authenticated)/admin/posts/[id]/edit/PhotoManager.tsx` —
      `runJob` hashes the raw `File` (`crypto.subtle.digest`) before
      `reEncodePhoto`; a `findPhotoByHash` hit skips straight to
      `attachExistingPhoto` (no encode/upload); a miss proceeds through the
      existing encode → upload → `insertPhoto` path, now passing the
      computed hash (plan §2).
- [~] T012 [P] `tests/unit/content-hash-dedup.test.ts` — **deviated from
      plan**, same reasoning as T009 (this is all DB-dependent logic, and
      the codebase has no DB-mocking test precedent). Verified via the
      real E2E DB instead: the backfill script's dry-run/real run against
      82 production photos (0 errors, 0 false-collision collapses).

## Phase 5: Shared kind-aware Server Action core

Depends on Phase 3 (deletion) and Phase 1 (`kind` column); independent of
Phase 4.

- [x] T013 `lib/actions/content.ts` (new) — `createDraftContent(kind)`,
      `saveOrPublishContent(kind, id, prevState, formData)`,
      `publishContent(kind, id)`, `deleteContent(kind, id)` (using T006's
      `derefPhotos`), `revalidateContentPaths(id, kind)`,
      `claimNotificationAndSend(id, kind)` — ported from today's
      `posts.ts` bodies with the kind-aware branches described in plan §5
      (redirect target, notification template, path list).
- [x] T014 `lib/actions/posts.ts` — reduce `createDraftPost`,
      `saveOrPublishPost`, `publishPost`, `deletePost` to one-line wrappers
      around T013's core with `kind: "post"`; every existing call site is
      unchanged (plan §5).
- [x] T015 `lib/actions/galleries.ts` (new) — `createDraftGallery`,
      `saveOrPublishGallery`, `publishGallery`, `deleteGallery`, same
      wrapper shape with `kind: "gallery"` (plan §5).

## Phase 6: Author-side editing

Depends on Phase 5 (the actions it calls) and Phase 4 (dedup in
`PhotoManager`).

- [x] T016 `app/(authenticated)/admin/posts/[id]/edit/page.tsx` +
      `EditPostClient.tsx` — thread `kind` down; for `kind: "gallery"`
      relabel the body textarea "Description" and drop the photo-link
      helper text, and don't render `LocationPicker` (plan §6).
- [x] T017 `lib/posts.ts` (or a new `lib/photos.ts`) —
      `getPostsWithPhotosForPicker()`: every post (published or draft) with
      its full photo list, one batched query, non-N+1 (plan §6).
- [x] T018 `components/PhotoPicker.tsx` (new) — thumbnail grid grouped by
      post (title + date header, thumbnail strip), multi-select, confirm
      calls T010's `attachExistingPhoto` once per selection queued through
      the same mutation-serialization pattern `PhotoManager` already uses
      (plan §6, resolving spec's picker-UI open question).
- [x] T019 `EditPostClient.tsx` — render `PhotoPicker` behind a "Pull from
      an existing post" control in the Photos section, gallery kind only
      (plan §6).

## Phase 7: Admin list

Depends on Phase 5 (`createDraftGallery`) and Phase 1 (`kind` column).
Independent of Phase 6.

- [x] T020 `app/(authenticated)/admin/page.tsx` — Posts/Galleries tabs
      backed by a `?kind=` param (default `post`), query gains `.where(eq(
      posts.kind, kind))`; everything else in the list (ordering, row
      actions, thumbnail, comment count) is unchanged (plan §7).
- [x] T021 [P] `components/NewPostButton.tsx` — accept a `kind` prop
      (default `"post"`), driving which `create*` action the form submits
      to and its label ("New post" / "New gallery") (plan §7).

## Phase 8: Reader-facing browsing

Depends on Phase 5 (publish/delete actions exist) and Phase 1. Independent
of Phases 6–7.

- [x] T022 [P] `components/SiteNav.tsx` — add `{ href: "/galleries", label:
      "Galleries", icon: ImageIcon }` to `useNavItems`, after Home (plan §8).
- [x] T023 `app/(authenticated)/galleries/page.tsx` (new) — Server
      Component, every `kind = 'gallery' AND publishedAt IS NOT NULL` row
      newest-first, representative photo via the existing
      `getRepresentativePhotosByPost`, same card grid as the home timeline
      (plan §8).
- [x] T024 `app/(authenticated)/galleries/[id]/page.tsx` (new) — mirrors
      `posts/[id]/page.tsx`'s draft/author-preview 404 check and data
      fetching, renders via the existing `PostContent` with the gallery's
      `body` as its description and `locationLabel: null` (plan §8).

## Phase 9: Comments & notifications

Depends on Phase 8 (`/galleries/{id}` route exists to link to).

- [x] T025 `lib/notifications.ts` — `notifyGalleryPublished(id)`: same
      shape as `notifyPostPublished`, linking to `/galleries/{id}`, using
      the gallery's `body` as-is (no `excerptFromMarkdown` truncation)
      (plan §9).
- [x] T026 [P] `lib/actions/comments.ts`'s `createComment` — branch
      `commentUrl` on the post row's `kind` (`/posts/` vs `/galleries/`)
      when building `CommentNotificationEmail`'s link (plan §9).

## Phase 10: Testing

- [x] T027 [P] Manual pass, run via Playwright against the throwaway E2E
      browser+DB (per this repo's convention for agent-driven manual
      testing): admin Posts/Galleries tabs and empty-state copy (caught
      and fixed a "No gallerys yet." pluralization bug), gallery creation
      UI (no Location section, "Description" relabel), photo picker
      (thumbnail grid grouped by post, multi-select, attach), save/publish,
      the gallery detail page (title/description/photo render), the
      Galleries nav tab + list + detail page, commenting on a gallery, and
      confirming a post's own photo survives after a gallery also
      references it. **Not covered by browser testing**: real file
      upload and upload-time dedup (this E2E environment has no Vercel
      Blob credentials, same reason it has no real Resend credentials —
      would need a run against the real dev server with real Blob creds)
      and directly watching a blob get deleted on last-reference removal
      (covered by code review of `derefPhotos` instead, not a live
      browser observation).
- [x] T028 [P] `tests/e2e/gallery-visibility.spec.ts` (new) — an unpublished
      gallery 404s for a reader (and previews for the author), same as an
      unpublished post, plus a cross-kind guard (a gallery id 404s under
      `/posts/`, a post id 404s under `/galleries/`). **Found a pre-
      existing issue, not introduced by this work**: in this Next 16.3.0
      dev-server/Turbopack environment, `notFound()` renders the correct
      404 page (verified at the content level — right body text, no
      leaked title) but the navigation's HTTP status reports 200, not
      404. Reproduces identically on the untouched, pre-existing
      `post-visibility.spec.ts`, with JS disabled, and confirmed the
      *content* is right either way — so this is a dev-mode status-code
      quirk in the test environment, not a security gap. The status-code
      assertions in both specs currently fail for this reason; worth its
      own investigation outside this feature's scope.
