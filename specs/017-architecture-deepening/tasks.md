# Tasks: Architecture Deepening

One part at a time, in order. Each part ends green (lint, unit, tsc, build,
its targeted e2e, full e2e) and is its own commit with its own patch bump.
Don't start a part until the previous one is committed. If a step turns
out to need a migration, a UX change, or anything in spec section 9, stop
and report instead of building it.

Before each part: read the files it touches in full, and
`node_modules/next/dist/docs/01-app/02-guides/data-security.md` ("Built-in
Server Actions Security features") once. Never read `.env*` files other
than letting the e2e tooling load `.env.e2e`.

## Part A: Media attachments module (1.22.2)

- [x] A001 `tests/e2e/db-helpers.ts`: in `resetDb()`, add `await testDb.delete(schema.videos);` after the photos delete, with a one-line comment (videos, like photos, outlive posts)
- [x] A002 Write `tests/e2e/media-attach.spec.ts` (plan A5): login as author (`loginAs`, `AUTHOR_PASSWORD`) on a `createTestPost({ title: "Video dedup", published: false })` edit page; fill the "YouTube or image link" box with `https://www.youtube.com/watch?v=dQw4w9WgXcQ`, click the Add button, wait for one "Delete video" button; repeat; assert `getByRole("button", { name: "Delete video" })` has count 1 and the DB has exactly one `post_media` row for the post. Run it and confirm it FAILS on current code (2 rows)
- [x] A003 Create `lib/media-attachments.ts` (plan A2, A3): header comment (not "use server", why); move `assertVercelBlobUrl`, `attachAtNextPosition`, `photoMediaItem` from `lib/actions/media.ts` and `derefPhotos`/`derefVideos` from `lib/actions/media-refs.ts` with their comments; add private `getOrCreate`, `attachOnce`, `release`; export `attach`, `detach`, `deletePostWithMedia`, and the `AttachSource`/`AttachResult` types
- [x] A004 `lib/actions/media.ts`: rewrite `insertPhoto`, `attachExistingPhoto`, `attachVideo`, `attachExternalImage`, `deleteMedia` as requireAuthor + one module call, mapping results to today's return shapes (plan A3 table). Leave `findPhotoByHash`, `fetchPostsForPicker`, `reorderMedia` as they are. Trim the per-action comments to what each action decides
- [x] A005 `app/(authenticated)/admin/posts/[id]/edit/MediaManager.tsx` line 222: change `setMedia((prev) => [...prev, item])` to dedupe by id like the other three paths, with a short comment (the server may return an existing attachment)
- [x] A006 `lib/actions/content.ts` `deleteContent`: replace the referencedMedia select, posts delete and deref calls with `await deletePostWithMedia(id)`; keep revalidate and redirect. Move its cascade comment into `deletePostWithMedia`
- [x] A007 Delete `lib/actions/media-refs.ts`; `grep -rn "media-refs\|derefPhotos\|derefVideos" app lib components tests` shows only `lib/media-attachments.ts`
- [x] A008 `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run build`
- [x] A009 `npx playwright test tests/e2e/media-attach.spec.ts` passes; then `npx playwright test tests/e2e/draft-cleanup-race.spec.ts tests/e2e/access-control.spec.ts tests/e2e/gallery-pinning.spec.ts`; then full `npm run test:e2e`
- [ ] A010 Browser check on `scripts/run-e2e-dev.sh` (fixture author password from `tests/e2e/fixtures.ts`): paste a YouTube link twice (one tile); paste an image link twice if an outside image URL is reachable (one tile); remove a video and a photo; delete a whole draft with media
- [x] A011 Bump `package.json` to 1.22.2; commit ("Attach media through one module; stop duplicate videos")
- [ ] A012 (Human, optional, read-only) see whether the bug already left duplicate attachments in prod: `SELECT post_id, video_id, count(*) FROM post_media WHERE video_id IS NOT NULL GROUP BY 1, 2 HAVING count(*) > 1;` Removing duplicates is a human call (each is a visible tile the author can delete in the editor)
- [x] A013 (Orchestrator) Thinker build-gate review of the Part A diff (one combined review of 4527d8d..318d835: GO, no blockers; MINOR fixes in 1.22.6)

## Part B: Content lifecycle module (1.22.3)

- [x] B001 Create `lib/content-kind.ts` (plan B2): `ContentKind`, `toContentKind`, `editPath`, `publicPath`, `listPath`, `canViewContent`, and `SaveContentState` moved verbatim (with its field comments) from `lib/actions/content.ts`
- [x] B002 Create `lib/content-lifecycle.ts` (plan B2, B3): header comment carried from `lib/publishing.ts`; move `revalidateContentPaths`, `claimNotificationAndSend` (now no kind argument, kind from its RETURNING), `publishDueContent` (now one Drizzle UPDATE, same semantics, `sql\`now()\`` for the clock) from `lib/publishing.ts`; move every core function body from `lib/actions/content.ts` (`createDraft`, `isStillEmptyDraft`, `deleteIfEmptyDraft`, `publish`, `applySchedule` as `schedule`, `cancelSchedule`, `unpublish`, `setGalleryPinned`, `conflictState`, `save`, `getRevision`, `deleteContent`) with comments; add `publishNowSet()` and `publishable` and use them at all three publish sites; replace every kind parameter except `createDraft`'s with `RETURNING kind`
- [x] B003 Rewrite `lib/actions/content.ts` as thin wrappers only (plan B3 list): each is `await requireAuthor()` then one call; `scheduleContent` keeps `parseScheduledAt`. No function takes a kind except via the two `createDraft*` names. It may `export type { SaveContentState }` only if `npm run build` accepts it; otherwise clients import the type from `lib/content-kind`
- [x] B004 Update import sites (plan B3 table): `posts/[id]/page.tsx`, `galleries/[id]/page.tsx`, `EditPostForm.tsx` (single bound actions, `SaveContentState` type), `PublishControls.tsx` (drop `kind` prop) and its call site in `admin/page.tsx`, `DeletePostButton.tsx`, `NewPostButton.tsx`, `PinGalleryButton.tsx`, `app/api/drafts/[id]/cleanup/route.ts`, `app/api/cron/publish-scheduled/route.ts`, `app/api/cron/digests/route.ts`
- [x] B005 Detail pages: replace `!isPublished && session.role !== "author"` with `!canViewContent(row, session.role)`; keep the kind check, the parallel fetch and the "Independently re-verifies role" comment. Edit page and admin list "View" links use `publicPath(toContentKind(...), id)`
- [x] B006 Delete `lib/publishing.ts`, `lib/actions/posts.ts`, `lib/actions/galleries.ts`; run the plan B7 greps (all empty)
- [x] B007 `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run build`
- [x] B008 `npx playwright test tests/e2e/post-visibility.spec.ts tests/e2e/gallery-visibility.spec.ts tests/e2e/publish-notification-concurrency.spec.ts tests/e2e/edit-conflicts.spec.ts tests/e2e/gallery-pinning.spec.ts tests/e2e/access-control.spec.ts tests/e2e/draft-cleanup-race.spec.ts`; then full `npm run test:e2e`
- [ ] B009 Browser check (plan B7): publish a gallery from the admin list and from its preview; schedule and cancel a post; move a published post to drafts and republish (original date restored); create and abandon an empty draft (cleaned up)
- [x] B010 Bump to 1.22.3; commit ("Move content lifecycle into one module; read kind from the row")
- [x] B011 (Orchestrator) Thinker build-gate review of the Part B diff (one combined review of 4527d8d..318d835: GO, no blockers; MINOR fixes in 1.22.6)

## Part C: Photo links move with the media order (1.22.4)

- [x] C001 `lib/media.ts`: add `MediaOrderChange` and `reconcileMediaOrder` (plan C3)
- [x] C002 Write `tests/unit/media-order.test.ts` (plan C7); `npm test`
- [x] C003 Write `tests/e2e/media-body-remap.spec.ts` (plan C7, all three tests). Run it on current code and confirm test 3 FAILS (stored body not remapped after a remove in a conflicted tab); tests 1 and 2 may pass already
- [x] C004 `lib/media-attachments.ts`: add private `changeOrder` (plan C4, steps 1 to 6, the CTE through `rawSql`, max 3 tries); export `reorder`; change `detach` to return `MediaOrderChange | null`
- [x] C005 `lib/actions/media.ts`: `reorderMedia` and `deleteMedia` return the module's result
- [x] C006 `lib/posts.ts` `getPostMedia`: order by `position`, then `id`
- [x] C007 `EditPostForm.tsx` (plan C5): `remapLocal`, `commitMediaChange`, `waitForSaveIdle`, `mediaOpsRef`, `mediaSyncing`, `mediaConflict`; `submitSave`/`submitSchedule` skip during a media change; three buttons disabled while `mediaSyncing`; remove the save from the remap path; update the handle's comments
- [x] C008 `MediaManager.tsx` (plan C5): `linkSync` becomes `mediaSync`; `handleDragEnd` and `handleDelete` call `remapLocal` immediately and queue `commitMediaChange`; keep tile rollbacks and inverse local remaps; update comments
- [x] C009 `EditPostClient.tsx`: pass `mediaSync` for both kinds, `linkedCaptions` only for posts
- [x] C010 `lib/photo-link.ts`: update the header comment (plan C6)
- [x] C011 `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run build`
- [x] C012 `npx playwright test tests/e2e/media-body-remap.spec.ts tests/e2e/edit-conflicts.spec.ts tests/e2e/media-attach.spec.ts`; then full `npm run test:e2e`
- [ ] C013 Browser check (plan C9), including a drag while autosave is about to fire, and a keyboard reorder
- [x] C014 Bump to 1.22.4; commit ("Renumber photo links on the server with the reorder")
- [x] C015 (Orchestrator) Thinker build-gate review of the Part C diff (concurrency/storage correctness: red team, not just review) (one combined review of 4527d8d..318d835: GO, no blockers; MINOR fixes in 1.22.6)

## Part D: Edit session module (1.22.5)

- [x] D001 Move `LocationValue` to `lib/location.ts`; re-export it as a type from `LocationPicker.tsx`
- [x] D002 `lib/content-lifecycle.ts` `save` and `lib/content-kind.ts` `SaveContentState`: add `savedLocations` to every result that has `savedTitle` (plan D3)
- [x] D003 Create `lib/edit-session.ts` (plan D2, D3): state, events, `initEditSession`, `editSessionReducer`, `isDirty`, `hasUnsavedLocations`, `isConflicted`, `normalizeNewlines` with its comment
- [x] D004 Write `tests/unit/edit-session.test.ts` (plan D5); `npm test` green
- [x] D005 Create `app/(authenticated)/admin/posts/[id]/edit/useEditSession.ts` (plan D3 hook list): reducer, action state, one `latestRef`, autosave, freshness listener and `reloadTo` effect, `waitForSaveIdle`, `commitMediaChange`, unsaved-changes guard
- [x] D006 `EditPostClient.tsx`: call `useEditSession`; drop its locations state, freshness effect and `stale` state; pass session pieces to `EditPostForm`, `MediaManager` (`mediaSync`) and `LocationPicker` (`value`/`onChange`)
- [x] D007 `EditPostForm.tsx`: render from the session; keep only view state (tab, link picker, pending intent, keyboard) and DOM refs; `EditPostFormHandle` keeps only `insertPhotoLink`, which dispatches through the session; delete the mirrored refs, baseline state and `stale` prop
- [x] D008 `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run build`
- [x] D009 `npx playwright test tests/e2e/edit-conflicts.spec.ts tests/e2e/media-body-remap.spec.ts tests/e2e/publish-notification-concurrency.spec.ts tests/e2e/draft-cleanup-race.spec.ts`; then full `npm run test:e2e`
- [ ] D010 Browser check (plan D7), especially the saved-pin reload (fixed) and the unsaved-pin banner (unchanged)
- [x] D011 Bump to 1.22.5; commit ("Move edit-screen state into one session module")
- [x] D012 (Orchestrator) Thinker build-gate review of the Part D diff (one combined review of 4527d8d..318d835: GO, no blockers; MINOR fixes in 1.22.6)
