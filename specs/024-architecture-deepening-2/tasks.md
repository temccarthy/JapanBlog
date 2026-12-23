# Tasks: Architecture Deepening 2

Parts run in order. Each ends in one commit and can ship alone. Nothing is
pushed without asking.

## Part A: Emails and the bell (2.3.1)

- [ ] A001 Write `tests/unit/content-emails.test.ts` and the gallery case in `unread-threads.test.ts` (plan A4); watch them fail
- [ ] A002 Create `lib/content-emails.ts` (plan A1); move `publishSubject` in
- [ ] A003 `PostDigestEmail`: per-entry kind, "View the gallery →", heading and preview from `countNewContent`
- [ ] A004 Create `lib/send-content-emails.ts` (plan A2); delete `lib/digest-send.ts`; update the cron route
- [ ] A005 `content-lifecycle.ts`: call `sendNewPostEmails(id)`, no kind branch
- [ ] A006 `createComment` uses `sendReplyEmail`; `adminSendTestEmail` uses `sendTestEmail`; the subscriptions page uses `hasPublishedContent`
- [ ] A007 Bell: `path` on `UnreadThread`, used by `NotificationBell` (plan A3)
- [ ] A008 `tests/e2e/bell-gallery-reply.spec.ts`
- [ ] A009 Correct `specs/010-galleries/plan.md` section 9
- [ ] A010 All checks; bump to 2.3.1; commit

## Part B: Subscribers (2.3.2)

- [ ] B001 Write `subscription-input.test.ts` and the new `mutation-error.test.ts` cases; watch them fail
- [ ] B002 `describeMutationError` hides database errors; same for the photo upload route (plan B3)
- [ ] B003 Create `lib/attempt-policies.ts` and `lib/attempt-limit.ts`; move `createComment` onto them; delete both rate-limit files and their unit tests; fix the e2e imports
- [ ] B004 Create `lib/subscription-input.ts` and `lib/subscribers.ts` (plan B2)
- [ ] B005 `lib/actions/subscriptions.ts` becomes thin; the bounce webhook and manage page use the module; delete `lib/subscriptions.ts`
- [ ] B006 `resendManagementLink` limited; `ResendLinkForm` shows the message
- [ ] B007 `tests/e2e/subscribers.spec.ts`
- [ ] B008 All checks; bump to 2.3.2; commit

## Part C: Stored photos (2.3.3)

- [ ] C001 Write the new `orphan-blobs.test.ts` cases (plan C6); watch them fail
- [ ] C002 `selectUnusedPhotos` and the combined refusal in `lib/orphan-blobs.ts`
- [ ] C003 Create `lib/stored-media.ts` (plan C1); move the store and release code out of `media-attachments.ts`; delete `lib/orphan-blob-sweep.ts`; update the cron route
- [ ] C004 `attach` cleans up after a failure and handles a photo deleted in between (plan C2)
- [ ] C005 `deleteIfEmptyDraft` as one transaction (plan C4)
- [ ] C006 Scripts (plan C5)
- [ ] C007 E2E cases in `media-attach.spec.ts` and `draft-cleanup-race.spec.ts`
- [ ] C008 All checks; bump to 2.3.3; commit
- [ ] C009 (Human, before pushing) run `npx tsx scripts/delete-orphan-blobs.ts` against the real site and check the list

## Part D: Location list (2.3.4)

- [ ] D001 Write `tests/unit/location-list.test.ts`; watch it fail
- [ ] D002 Create `lib/location-list.ts` (plan D1)
- [ ] D003 `edit-session.ts` and `useEditSession.ts` hold the list; update `edit-session.test.ts` (plan D2)
- [ ] D004 `EditPostForm` hidden inputs from `toSubmit`; `save` echoes `savedLocationIds` and stops Publish and Schedule on an unnamed location (plan D3)
- [ ] D005 `LocationPicker` sends events, works by id, shows the note (plan D4)
- [ ] D006 `tests/e2e/unnamed-location.spec.ts`
- [ ] D007 Browser check on the E2E server, phone and desktop: add, drag, reorder and remove pins; reuse a past place; place two quickly and both get names; clear a saved name while autosave runs
- [ ] D008 All checks; bump to 2.3.4; commit

## Part E: Media queue (2.3.5)

- [ ] E001 Write `tests/unit/media-session.test.ts` (plan E6); watch it fail
- [ ] E002 Create `lib/media-session.ts` until E001 passes
- [ ] E003 Create `EDIT/media-ports.ts`
- [ ] E004 `EditPostSync` creates the session; `EditPostClient` reads it and calls `replaceItems` (plan E2)
- [ ] E005 `MediaManager` and `PhotoPicker` render from it; delete the refs and repeated rules (plan E5)
- [ ] E006 `DraftCleanupWatcher` moves in; delete `lib/upload-activity.ts` and its tests
- [ ] E007 Freshness check and "Load latest" wait for uploads (plan E3)
- [ ] E008 `useUnsavedChangesGuard` takes a reason (plan E4)
- [ ] E009 Browser check on the E2E server: keyboard and touch reorder, remove a linked photo, reorder as autosave is about to fire, the same link pasted twice
- [ ] E010 All checks; bump to 2.3.5; commit
- [ ] E011 (Human) with real uploads: pick ten photos and save the post on another device meanwhile; leave mid-upload by link and by closing the tab; retry a failed upload

## Finish

- [ ] F001 Update CLAUDE.md's Structure section for the new and removed `lib/` files
- [ ] F002 Ask before pushing; C009 must be done first
