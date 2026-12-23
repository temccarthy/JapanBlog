# Plan: Architecture Deepening 2

Five parts, one commit each, in spec order. File and function names below are
the ones to use. Shortcuts: `EDIT` is `app/(authenticated)/admin/posts/[id]/edit`.

Rules for every part:
- No migrations and no new dependencies.
- Modules without an author check of their own are plain modules, never
  "use server" files. Server Actions stay thin and keep `requireAuthor()` as
  their first line.
- Pure code lives in files that don't import `lib/db`, which throws without
  `DATABASE_URL`, so unit tests can import it.
- Read the relevant guide in `node_modules/next/dist/docs/` before changing
  anything Next-specific (AGENTS.md).

## Part A: Emails and the bell (2.3.1)

### A1. Pure half: `lib/content-emails.ts`
What every email says, with no database and no sending.

- `ContentSummary`: `{ id, kind, title, excerpt, url, photoUrl? }`
- `summarizeContent(row, media, origin)`: the only place a row becomes a
  summary. Kind comes from `toContentKind(row.kind)`, the link from
  `publicPath`. A post's excerpt is `excerptFromMarkdown(body)`, a gallery's
  is its body as it is. It also owns the photo/video/none image choice, which
  is written twice today.
- `countNewContent(items)`: "2 new posts", "1 new gallery", or "2 new posts
  and 1 new gallery".
- `manageUrl(origin, token)`, built in three places today.
- Builders that return an email ready for `sendOne`/`sendBatch`:
  `buildNewPostEmail` (with the `test` option), `buildWeeklyDigest`,
  `buildReplyEmail` and `buildReplyDigest`. The last two drop the author's
  own replies and return null when nothing is left to send.

`PostDigestEmail` takes each entry's `kind` for its link text, and its
heading and preview use `countNewContent`. The subject is
`${countNewContent(items)} this week from Tim goes to Japan`.

### A2. Sending half: `lib/send-content-emails.ts`
Loads rows, picks recipients, sends. Replaces `lib/digest-send.ts` and the
publish half of `lib/notifications.ts`.

- `sendNewPostEmails(id)`: replaces `notifyPostPublished` and
  `notifyGalleryPublished`. `claimNotificationAndSend` in
  `content-lifecycle.ts` loses its kind branch.
- `sendTestEmail(subscriber)`: the whole of today's four-step assembly in
  `adminSendTestEmail`. `hasPublishedContent()` answers the subscriptions
  page's `canSendTest`.
- `sendReplyEmail(reply)`: called from `createComment`.
- `runReaderDigestIfDue(now)` and `runReplyDigestIfDue(now)`: the claim and
  due logic moves unchanged. One private `recipients(frequency)` replaces the
  query written twice.

`publishSubject` moves into `content-emails.ts`.

### A3. The bell
`buildUnreadThreads` takes `{ title, kind }` per post instead of a title, and
`UnreadThread` gains `path` (`publicPath(kind, id)`). `NotificationBell` uses
`thread.path` for both the link and the "already on this page" check, so
smooth scrolling works on a gallery too. `lib/notifications.ts` keeps only
`getUnreadCommentThreads`.

### A4. Tests
- Unit, `tests/unit/content-emails.test.ts`: summaries for both kinds and all
  three image cases; the three count wordings and their singulars; the weekly
  digest's subject and each entry's link; both reply emails with a gallery
  reply, an author reply, and nothing left to send. Assert on the returned
  subject and the React element's props, not on rendered HTML.
- Unit, `unread-threads.test.ts`: a gallery thread's `path`.
- E2E, `tests/e2e/bell-gallery-reply.spec.ts`: seed a gallery and a reply,
  open the bell, tap the reply, land on `/galleries/<id>#comment-<id>` with
  the reply visible.

Also correct `specs/010-galleries/plan.md` section 9, which says the bell
needed no changes for galleries.

## Part B: Subscribers (2.3.2)

### B1. `lib/attempt-limit.ts`
`allowAttempt(kind: "reply" | "subscribe"): Promise<boolean>` owns the IP
lookup, the SERIALIZABLE insert, treating `40001` as over the limit, and
pruning. The long comment about why it must be SERIALIZABLE moves here from
`comments.ts`. Table names can't be query parameters, so each kind supplies
its own insert statement. Limits live in `lib/attempt-policies.ts`, which has
no database import because two e2e specs read them.

Delete `lib/comment-rate-limit.ts`, `lib/subscription-rate-limit.ts` and
their unit tests: `isRateLimited` is called only by those tests. The e2e
rate-limit specs cover the real query.

### B2. `lib/subscribers.ts`
A plain module. Functions take values, not `FormData`, and return
`{ ok: true, ... } | { ok: false, error }` with fixed messages.

- `subscribe(email, frequency)`: one `INSERT ... ON CONFLICT (email) DO
  UPDATE SET frequency RETURNING management_token, confirmed_at`. This
  replaces the lookup, the insert and the dead `23505` branch, so two
  simultaneous sign-ups can't fail. It sends the confirmation email when
  `confirmed_at` is null.
- `addConfirmed`: `ON CONFLICT DO NOTHING`; no row back means "That email is
  already subscribed."
- `updateSubscriber(id, ...)`: catches a duplicate through
  `asNeonDbError(error)?.code === "23505"` and gives the same message.
- `setFrequencyByToken`, `confirmByToken`, `removeByToken`, `removeByEmail`
  (the bounce webhook), `removeById`, `listSubscribers`,
  `getSubscriberByToken` (from `lib/subscriptions.ts`, which goes away).
- `sendFreshLink(email)`: sends the confirmation or management link, or
  nothing, and never says which.

`parseSubscriptionInput(rawEmail, rawFrequency)` in the pure
`lib/subscription-input.ts` does the email and frequency checks. The two sets
of wording for a missing frequency stay as they are, passed by the caller.

`lib/actions/subscriptions.ts` keeps every action's name, arguments and return
shape. `ResendLinkState` gains `error`, shown by `ResendLinkForm` with
`FormError`. `resendManagementLink` calls `allowAttempt("subscribe")` before
looking at the address.

### B3. Database errors never reach the screen
`describeMutationError` returns the fallback for a database error. It runs in
the browser too, so it can't import the database driver. It recognises
`error.name === "NeonDbError"` or a message starting "Failed query:", which is
how Drizzle's wrapper always begins. `api/photos/upload/route.ts:39` returns
`error.message` directly; use the same helper's check there.

### B4. Tests
- Unit: `subscription-input.test.ts`; two new cases in
  `mutation-error.test.ts`.
- E2E, `tests/e2e/subscribers.spec.ts`: editing a subscriber to another's
  email shows "That email is already subscribed." and changes nothing; the
  fourth "Send me a link" shows the wait message, using an unsubscribed
  address so no email is attempted.
- The existing token-flow and rate-limit specs must pass, with only import
  paths changed.

## Part C: Stored photos (2.3.3)

### C1. `lib/stored-media.ts`
Owns `photos` and `videos` rows and Blob files. `lib/media-attachments.ts`
keeps the post's list: attach once, position and order.

- `storeUpload`, `storeOutsideImage`, `storeVideo`: today's `getOrCreate`
  calls.
- `release(refs)`: moved, with the check folded into the delete:
  `DELETE FROM photos WHERE id = ANY(...) AND NOT EXISTS (SELECT 1 FROM
  post_media ...) RETURNING blob_url, thumb_url`. The foreign key has no
  cascade, so a photo attached during the delete makes the database refuse it
  (`23503`). Treat that as still in use: fall back to one row at a time, and
  skip the ones refused.
- `planReclaim(now)`: lists blobs, reads photos and whether each is attached,
  and returns what would go. Deletes nothing.
- `reclaim(now)`: runs the plan if the safety stops allow it, deletes the
  rows first and their files second, then the unreferenced files as today.

### C2. Attaching that fails partway
In `attach`, once the row exists:
- If attaching fails for any reason, `release` that row, then report the
  failure. `release` checks for other uses, so a shared photo is safe.
- If it fails with `23503` on `post_media_photo_id_photos_id_fk`, the photo
  was deleted in between. For an existing photo, return `gone`, which already
  makes the editor upload it again. For an upload, store the row again and
  retry once.
- An upload that lost to an identical one deletes its own duplicate files only
  after attaching succeeds, so the retry still has files to point at.

### C3. What gets reclaimed
`selectUnusedPhotos(photos, blobs, now, minAgeMs)` joins the pure
`lib/orphan-blobs.ts`. A photo qualifies when it has no attachment, has a
`blobUrl`, its files are in the listing under an upload path, and every one of
them is at least a day old. A photo whose file isn't in the listing has no
known age, so it's skipped.

`sweepRefusal` counts these photos' files together with the unreferenced ones
against the 25% limit. That also covers a misread `post_media`, since every
photo would look unused at once.

The cron route calls `reclaim`. Its result key stays `orphanBlobs`.

### C4. Empty drafts
`deleteIfEmptyDraft` keeps its grace period, then runs one Read Committed
transaction of two statements:
1. `SELECT id FROM posts WHERE id = ... AND title = '' FOR UPDATE`
2. `DELETE FROM posts WHERE id = ... AND title = '' AND NOT EXISTS (SELECT 1
   FROM post_media WHERE post_id = ...)`

A single `DELETE` isn't enough. It could wait for a photo being attached, then
judge "empty" from before the photo existed and delete both. The lock waits
for that photo first, and the second statement then sees it.

### C5. Scripts
- `delete-orphan-blobs.ts` prints the unused photos (id, files, upload day,
  size) before the unreferenced files. `--delete` removes both. Unused photos
  always need to be a day old, even though this script allows an hour for
  unreferenced files.
- `blob-usage.ts` uses the module's listing instead of its own copy.

### C6. Tests and release gate
- Unit, `orphan-blobs.test.ts`: attached, too new, one file too new, outside
  image, missing file, and the combined refusal.
- E2E, in `media-attach.spec.ts`: open a draft, delete its row through
  `testDb`, paste a YouTube link, and expect no `videos` row left. This needs
  no Blob credentials.
- E2E, `draft-cleanup-race.spec.ts` still passes, plus a draft with a photo
  and no title survives a call to its cleanup route.
- **Before this part is pushed to `main`**, the author runs
  `npx tsx scripts/delete-orphan-blobs.ts` (list only) and checks the list.
  The next daily run after a deploy deletes for real.

## Part D: Location list (2.3.4)

### D1. `lib/location-list.ts`
A pure module, the same shape as `edit-session.ts`.

- Entry: `{ id, latitude, longitude, label, saved: ParsedLocation | null }`.
  Ids come from a counter in the state, not `randomUUID()`, so server and
  browser render the same ones.
- State: `{ entries, selectedId, nextId }`.
- Events: `added`, `placedAt` (the map click: moves the selected one or adds
  one), `moved`, `namedPick`, `labelTyped`, `nameFound`, `removed`,
  `shifted`, `selected`, `saved`.
- `nameFound` carries the entry's id and the coordinates that were looked up.
  It applies only if that entry is still there, still at those coordinates and
  still unnamed. That replaces the single shared token.
- `toSubmit(list)`: what a save sends. A named entry sends itself, an unnamed
  one sends its `saved` version, and one never saved sends nothing.
- `unnamedCount(list)`.

### D2. Edit session
`current.locations` becomes this list, and `locationsChanged` becomes a
`location` event that passes through to the list's reducer. Each submitted
location also carries a hidden `locationId`. The save echoes those ids back as
`savedLocationIds`, so `saveSettled` can mark exactly which entries were
saved, even if the author has typed since. The server does nothing else with
them.

`hasUnsavedLocations` keeps comparing what's on screen with the baseline, so
an unnamed location still gives the conflict banner instead of being replaced
silently by another device's version.

### D3. Saving and publishing
`EditPostForm` renders its hidden inputs from `toSubmit`, plus
`unnamedLocations` with the count. In `content-lifecycle.ts`, `save` returns
"Name or remove the unnamed location first." for the publish and schedule
intents when that count isn't zero, before any write. `parseLocationList`
stays strict: a blank name or bad coordinates reaching the server is still an
error.

### D4. `LocationPicker`
Keeps the map, markers, search and the lookup request. It sends events and
draws the list, using entry ids instead of indexes. The list and selection refs
go. One ref to the latest list stays, because the map's listeners are attached
once. Each unnamed row shows "Add a name to save this location." in the small
subtle text style already used under the map.

### D5. Tests
- Unit, `location-list.test.ts`: every event; two lookups finishing in either
  order; a lookup arriving after a move, a removal or typing; selection after
  reorder and removal; `toSubmit` for all three cases; `saved` with typing
  since the submit.
- Unit, `edit-session.test.ts`: updated for the new shape.
- E2E, `tests/e2e/unnamed-location.spec.ts`: "+ Add" and leave it unnamed,
  type a body, Save, and the body is stored with no location; Publish shows
  the message and the post stays a draft; clear a seeded location's name, Save,
  and the stored row is unchanged.

## Part E: Media queue (2.3.5)

### E1. `lib/media-session.ts`
`createMediaSession({ postId, items, ports })`, with no React.

- `getSnapshot()`: `{ items, jobs, uploading, error }`, a new object only when
  something changed. `subscribe(listener)`. Together they fit
  `useSyncExternalStore`.
- `addFiles(files)`, `retry(jobId)`, `addLink(url)`, `attachExisting(photoId)`,
  `move(id, overId)`, `remove(id)`.
- `replaceItems(items)`: adopts a reloaded version. Jobs stay.
- `connect(sync)`: the current edit session's `remapLocal` and
  `commitMediaChange`.
- `whenIdle()`: resolves when no upload is running.

Inside, once each: the write queue, the pick-order turns, skipping an item
already shown, and undoing a failed move or removal. A failure never blocks
the queue. Comments explaining those rules move with them.

`ports` are the outside calls: the Server Actions, the Blob upload, hashing,
re-encoding and `describeMutationError`. `EDIT/media-ports.ts` is the real set
and the tests have an in-memory set. `describeMutationError` rethrows a
sign-in redirect, and that must still reach Next as it does today.

### E2. Where it lives
`EditPostSync` creates it once, above the key that remounts `EditPostClient`,
so running uploads, failed uploads and their Retry buttons survive a reload.
On mount, `EditPostClient` calls `replaceItems` with the server's list in a
layout effect, so the old list never paints.

`DraftCleanupWatcher` moves inside `EditPostSync` and uses the session's
`uploading` and `whenIdle`. It's still rendered only for a post that loaded
with an empty title. `lib/upload-activity.ts` goes away, and its tests' cases
move to the media session's.

### E3. Waiting before a reload
`useEditSession` takes `uploading`.
- The freshness check does nothing while uploads run, and runs again when they
  finish. It decides then, not before, so anything typed during the wait gives
  the conflict banner instead of being lost.
- "Load latest" in the banner waits for `whenIdle()`, showing its existing
  loading state, then reloads.

### E4. Leaving mid-upload
`useUnsavedChangesGuard(reason)` takes `"unsaved" | "uploading" | null` and
picks the message. Unsaved writing wins when both apply.

### E5. `MediaManager`
Keeps tiles, drag sensors, the link box, the photo picker and the "this photo
is linked" question, which needs a dialog. `mediaIdsRef`, `mutationQueueRef`,
`insertTurnRef` and all four add paths' copies of the rules go.

### E6. Tests
Write `tests/unit/media-session.test.ts` against the interface above first,
and watch it fail:
- Picked order is kept when the second file finishes first.
- A failed first file doesn't hold up the second; Retry then adds it.
- A file already stored attaches without an upload; one deleted in between is
  uploaded instead.
- Adding the same item by upload, picker or link shows it once.
- Two quick moves are written in order.
- A failed move and a failed removal restore their own change only, and send
  the matching link renumbering.
- `whenIdle` waits for every upload, and `replaceItems` keeps jobs.

E2E: `media-attach`, `media-body-remap`, `edit-conflicts` and
`draft-cleanup-race` cover the seam with the editor. The upload itself needs
Blob credentials the E2E run doesn't have, so uploads through the real page
are checked by hand (tasks E011).

## Checks after every part
Lint, `npx tsc --noEmit`, `npm test`, `npm run build`, and the full e2e suite.
The e2e suite stays serial (one shared database); the others can run at the
same time.

## Risks
- **C deletes stored files.** Covered by the day-old rule, the database's own
  refusal, the 25% stop and the author's list-only check.
- **E changes how saves and media changes take turns.** `commitMediaChange`
  itself doesn't change, tests come first, and it goes last so A to D can ship
  without it.
- **Rolling back.** No stored data changes shape, so each part can be reverted
  alone, newest first.
