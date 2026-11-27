# Plan: Architecture Deepening

Technical plan for [spec.md](spec.md). Four parts, built and committed in
order A, B, C, D. Each part's section lists: problem, interface, what moves
behind the seam, what is deleted, tests, risks, and a verification
checklist. Task-level steps are in [tasks.md](tasks.md).

Rules that hold for every part:

- **Defense in depth stays.** Every exported Server Action keeps
  `await requireAuthor()` as its first line, and every role-dependent page
  keeps its own `getSession()`/`requireAuthor()` call, even though
  `proxy.ts` also gates (see `lib/require-author.ts`).
- **Logic that must not be an endpoint lives outside "use server" files.**
  Per Next's own docs (`node_modules/next/dist/docs/01-app/02-guides/
  data-security.md`, "Built-in Server Actions Security features"), every
  exported function of a "use server" file is reachable by a direct POST,
  whether or not the app imports it. So the deep modules below are plain
  server modules, and the "use server" files hold only thin wrappers
  (requireAuthor, then one call). A "use server" file may still export
  types (they are erased), but never re-export a function from a plain
  module: Next rejects `export { x } from`, and a wrapper is the point.
- **Keep the rationale comments.** When code moves, its comment moves with
  it, updated only where the code it describes changed. Several of these
  comments record a production bug that the code shape prevents.
- **No migrations.** If anything below seems to need one, stop and say so.

---

## Part A: Media attachments module

### A1. Problem
Four Server Actions in `lib/actions/media.ts` (`insertPhoto`,
`attachExistingPhoto`, `attachVideo`, `attachExternalImage`) each
reimplement some of: get-or-create the photo/video row with 23505 reuse,
the "already attached to this post" guard, and the next-position insert.
They differ by accident:

- `attachVideo` has no already-attached guard, so pasting the same YouTube
  link twice into one post inserts a second post_media row. MediaManager
  only dedupes by the returned attachment id, which is new, so a second
  tile appears. (Confirmed in code: lines 169-199.)
- `insertPhoto`'s 23505 reuse path (two uploads of the same new file) has
  no guard either, and MediaManager's upload path appends without deduping
  (`setMedia((prev) => [...prev, item])`, MediaManager.tsx line 222).

Removal is split the same way: `deleteMedia` and `deleteContent`
(`lib/actions/content.ts`) each must remember to call
`derefPhotos`/`derefVideos` from `lib/actions/media-refs.ts` after their
post_media rows go.

### A2. Interface
New plain server module `lib/media-attachments.ts` (not "use server"; header
comment says why, modeled on `lib/publishing.ts`'s):

```ts
export type AttachSource =
  | { kind: "upload"; blobUrl: string; thumbUrl: string; contentHash: string }
  | { kind: "photo"; photoId: string }
  | { kind: "youtube"; url: string }
  | { kind: "external"; url: string };

export type AttachResult =
  | { ok: true; item: MediaItem }
  | { ok: false; reason: "gone" }                    // existing photo was deleted meanwhile
  | { ok: false; reason: "rejected"; error: string }; // bad link, not an image, etc.

export async function attach(postId: string, source: AttachSource): Promise<AttachResult>;
export async function detach(postId: string, attachmentId: string): Promise<void>;
export async function deletePostWithMedia(postId: string): Promise<{ kind: string } | null>;
```

Three functions. Callers never see photos/videos rows, positions, 23505, or
orphan cleanup. (Part C changes `detach`'s return type and adds `reorder`.)

### A3. What moves behind the seam
Private to `lib/media-attachments.ts`:

- `assertVercelBlobUrl` (throws, as today: a non-Blob URL can't have come
  from our upload pipeline, so it's tampering, not author feedback).
- `photoMediaItem` (the MediaItem builder via `photoDisplayUrls`).
- `attachAtNextPosition` (unchanged SQL; keep its comment).
- New `getOrCreate(insert, findExisting)`: runs the insert, and on a 23505
  runs `findExisting()`; if that finds nothing, rethrows the original error.
  Used for all three row-creating sources: upload (by `contentHash`),
  youtube (by `youtubeId`), external (by `sourceUrl`). The comment from
  `insertPhoto`'s catch block (why losing the race isn't an error) moves
  here.
- New `attachOnce(postId, ref: { photoId } | { videoId })`: selects the
  existing post_media row for that post and photo/video, returns it if
  found, else `attachAtNextPosition`. This is now the only way a row is
  inserted, so every source gets the guard by construction. Keep the
  comment that post_media has no uniqueness, so this is the only guard.
- Source handling inside `attach`, a `switch (source.kind)`:
  - upload: assert both URLs, getOrCreate the photo.
  - photo: select by id; none means `{ ok: false, reason: "gone" }`.
  - youtube: `parseYouTubeId`; null means rejected with today's message
    "That doesn't look like a YouTube video link."; getOrCreate the video.
  - external: `parseExternalImageUrl`, `fetchExternalImage`,
    `describeFetchFailure` exactly as today; getOrCreate by `sourceUrl`.
  Then `attachOnce`, then build the MediaItem (photo via `photoMediaItem`,
  video as today's literal).
- `derefPhotos`/`derefVideos` move here from `lib/actions/media-refs.ts`
  (unchanged bodies and comments, now private). New private
  `release(refs: { photoId: string | null; videoId: string | null }[])`
  splits refs and calls both.
- `detach`: today's `deleteMedia` body after requireAuthor (select the row,
  delete it, release).
- `deletePostWithMedia`: select the post's post_media refs, then
  `db.delete(posts).where(eq(posts.id, postId)).returning({ kind: posts.kind })`
  (cascade removes post_media), then release, then return the deleted row's
  kind or null if no row matched. Same order as today's `deleteContent`:
  post row first, orphan cleanup after, so a failed cleanup only ever
  strands an unreferenced photo, never a post without its media. Returning
  `kind` is for Part B, which needs it for the list path.

The Server Actions in `lib/actions/media.ts` keep their exact names,
arguments and return shapes, so `MediaManager.tsx` needs only the one
dedupe fix:

| Action | Body after requireAuthor() |
| --- | --- |
| `insertPhoto(postId, blobUrl, thumbUrl, contentHash): MediaItem` | `attach(... "upload" ...)`; ok gives item; anything else throws (cannot happen for upload) |
| `attachExistingPhoto(postId, photoId): MediaItem \| null` | `attach(... "photo" ...)`; gone gives null |
| `attachVideo(postId, rawUrl): MediaItem` | `attach(... "youtube" ...)`; rejected throws `new Error(error)` as today |
| `attachExternalImage(postId, rawUrl)` | `attach(... "external" ...)`; maps to today's `{ ok, item } \| { ok: false, error }` |
| `deleteMedia(postId, mediaId)` | `detach(postId, mediaId)` |
| `reorderMedia` | unchanged in Part A |
| `findPhotoByHash`, `fetchPostsForPicker` | unchanged |

The existing comments above each action shrink to what the action itself
decides (its return shape and why); the shared rationale lives once in the
module.

`lib/actions/content.ts`'s `deleteContent` becomes: requireAuthor,
`await deletePostWithMedia(id)`, then the same revalidate + redirect. The
deref imports go away.

### A4. What is deleted
- `lib/actions/media-refs.ts` (folded into the module).
- The four copies of get-or-create/guard/position code in
  `lib/actions/media.ts`.
- The `referencedMedia` select and the two deref calls in `deleteContent`.

### A5. Tests
- **New e2e** `tests/e2e/media-attach.spec.ts`: author opens a draft's edit
  page, pastes the same YouTube URL into "YouTube or image link" twice
  (clicking Add each time, waiting for the first tile), then asserts one
  "Delete video" button on the page and one post_media row for the post in
  the DB. Why e2e and not unit: the bug lives in DB-touching code, the unit
  suite has no database by design, and building DB-backed unit infra would
  be scope creep. This one spec guards the attach-once rule that every
  source now shares. attachVideo makes no network call, so it runs offline.
- **db-helpers change**: `resetDb()` also clears `schema.videos` (after
  posts, like photos). Today videos are never reset, which this spec would
  otherwise leak between runs.
- Kept: all existing unit and e2e tests. Removed: none.

### A5a. Deviations (as built)
- The e2e spec counts "Delete video" buttons inside the sortable tile grid
  (`[aria-roledescription="sortable"]`), not page-wide: unscoped, the page
  reports two such buttons per tile, so "one button" would never hold. Same
  intent (one tile), verified failing before (2 tiles) and passing after.
- `package-lock.json`'s top-level version was stale at 1.21.0; set to 1.22.2.
- `getOrCreate` rethrows the original 23505 when `findExisting` returns
  nothing, as planned; `detach`/`deletePostWithMedia` as planned.

### A6. Risks
- Moving `derefPhotos` must keep "DB rows first, then blobs" and "never
  `del()` a source URL". Move the bodies verbatim.
- `insertPhoto`'s reuse path now returns an existing attachment when the
  photo was already in this post, so MediaManager's upload path must dedupe
  by id like the other three paths already do, or a tile duplicates
  client-side. That's task A5's one-line fix.
- Two concurrent attaches of the same photo to the same post from two tabs
  can both pass `attachOnce`. Within a tab, MediaManager's mutation queue
  serializes them. Closing it across tabs needs the index in spec section
  9 item 5. Not planned.

### A7. Verification checklist
- `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run build`
- `npx playwright test tests/e2e/media-attach.spec.ts` fails before the
  module change (write it first) and passes after
- `npx playwright test tests/e2e/draft-cleanup-race.spec.ts tests/e2e/access-control.spec.ts tests/e2e/gallery-pinning.spec.ts`
- Full `npm run test:e2e`
- `grep -rn "media-refs\|derefPhotos\|derefVideos" app lib components`
  shows only `lib/media-attachments.ts`
- `lib/media-attachments.ts` has no "use server" line, and is imported only
  by files under `lib/actions/`
- Version bump: patch, 1.22.1 to 1.22.2 (bug fix plus refactor)

---

## Part B: Content lifecycle module

### B1. Problem
- The publish rules (`title <> ''`, `COALESCE(publishedAt,
  originalPublishedAt, now())`, clearing `scheduledAt`) are written three
  times: `publishContent`, the publish branch of `saveOrPublishContent`
  (both `lib/actions/content.ts`), and `publishDueContent`'s raw SQL
  (`lib/publishing.ts`).
- `editPath`/`publicPath`/`listPath` are defined twice (content.ts and
  publishing.ts), and the edit page and admin list build the public path a
  third and fourth way.
- `ContentKind` is an argument even though `posts.kind` is on the row.
  Since `lib/actions/content.ts` is itself a "use server" file, its
  kind-taking exports (`publishContent(kind, id)`, `deleteContent(kind,
  id)`, and the rest) are directly callable endpoints. `publishPost(galleryId)`
  would send the post email and revalidate post paths for a gallery.
- The "published, or the viewer is the author" check is written in both
  detail pages.

Correction to the brief: there are not only "per-kind wrappers" to judge.
The kind-taking core functions in content.ts are themselves endpoints
today, because content.ts is "use server". Moving the core out of a "use
server" file is required, not optional.

### B2. Interface
Two new modules.

`lib/content-kind.ts`: pure, safe to import from client components and
pages:

```ts
export type ContentKind = "post" | "gallery";
export function toContentKind(kind: string): ContentKind;  // "gallery" stays gallery, anything else is post
export function editPath(id: string): string;
export function publicPath(kind: ContentKind, id: string): string;
export function listPath(kind: ContentKind): string;
export function canViewContent(item: { publishedAt: Date | null }, role: string | undefined): boolean;
export interface SaveContentState { ... }   // moved verbatim from content.ts
```

`lib/content-lifecycle.ts`: plain server module, not "use server". Header
comment carries `lib/publishing.ts`'s warning (never re-export through a
"use server" file; `publishDueContent` has no author check of its own):

```ts
export async function createDraft(kind: ContentKind): Promise<never>;   // inserts, redirects
export async function deleteIfEmptyDraft(id: string): Promise<void>;
export async function publish(id: string): Promise<void>;
export async function schedule(id: string, at: Date): Promise<{ error?: string }>;
export async function cancelSchedule(id: string): Promise<void>;
export async function unpublish(id: string): Promise<void>;
export async function setGalleryPinned(id: string, pinned: boolean): Promise<void>;
export async function save(id: string, formData: FormData): Promise<SaveContentState>;
export async function getRevision(id: string): Promise<number | null>;
export async function deleteContent(id: string): Promise<never>;          // redirects
export async function publishDueContent(): Promise<{ published: number }>;
```

No function except `createDraft` takes a kind.

### B3. What moves behind the seam
Private to `lib/content-lifecycle.ts`:

- **One publish rule**, as two shared Drizzle fragments with the COALESCE
  and title-guard comments attached:
  - `publishNowSet()` returns `{ publishedAt: sql\`coalesce(...)\`,
    scheduledAt: null }`, used by `publish` and by `save`'s publish branch.
  - `publishable` = `ne(posts.title, "")`, used in the WHERE of `publish`,
    `applySchedule` and `publishDueContent`.
  - `publishDueContent` moves from raw SQL to one Drizzle UPDATE with the
    same semantics: `SET published_at = scheduled_at, scheduled_at = NULL,
    updated_at = now()` (database clock, kept as `sql\`now()\``) `WHERE
    scheduled_at <= now() AND published_at IS NULL AND title <> ''
    RETURNING id, kind`. Still one statement, so the "concurrent runs
    serialize on the row lock" comment stays true. Note in a comment that
    a scheduled publish deliberately uses the scheduled time, not
    `original_published_at` (spec section 9 item 6).
- **Kind from the row.** Every write that needs a kind gets it with
  `RETURNING kind`, through `toContentKind`:
  - `publish`: `UPDATE ... RETURNING { kind }`. Zero rows (empty title, or
    gone) means return without claiming or revalidating; nothing changed.
  - `claimNotificationAndSend(id)` (moved from publishing.ts, private, no
    kind argument): its claim UPDATE already returns `skipNotification`;
    add `kind` and branch on that.
  - `revalidateContentPaths(id, kind)` moves here, private, unchanged
    comment. Callers pass the kind they just got from a RETURNING.
  - `applySchedule(id, at)`: its UPDATE returns `kind`; the rollback branch
    uses that kind. If zero rows, the existing error branches run (no
    revalidate is needed there).
  - `cancelSchedule`, `unpublish`: `RETURNING { kind }`; revalidate only if
    a row matched. (Today they revalidate even on zero rows. That is only
    a few extra cache invalidations with nothing to invalidate, so skipping
    them changes nothing visible.)
  - `save`: the revision-gated UPDATE returns `{ id, revision, kind }`. The
    "still there?" select in the zero-rows branch also selects `kind`, so
    `conflictState(kind)` keeps its wording ("This gallery was changed on
    another device...").
  - `deleteContent(id)`: `deletePostWithMedia(id)` from Part A returns the
    deleted row's kind; revalidate `/admin` and `listPath(kind)` when a row
    was deleted, then `redirect("/admin")` either way (as today).
- `isStillEmptyDraft`, `EMPTY_DRAFT_GRACE_MS`, `conflictState`, and all of
  `saveOrPublishContent`'s parsing and comments move verbatim into `save`.
  Its result shape doesn't change in Part B (Part D adds
  `savedLocations`).

`lib/actions/content.ts` stays the one "use server" file for content, and
becomes thin. Each export is `await requireAuthor()` then one call:

```ts
createDraftPost()  createDraftGallery()
publishContent(id)  unpublishContent(id)
scheduleContent(id, formData)        // parses scheduledAt, as today, then schedule()
cancelContentSchedule(id)
saveOrPublishContent(id, prevState, formData)
deleteContent(id)  deleteIfEmptyDraft(id)
getContentRevision(id)
pinGallery(id)  unpinGallery(id)
```

`scheduleContent` keeps its `parseScheduledAt` call in the action (input
parsing belongs at the endpoint) and passes a Date to the module.

Do the per-kind wrapper files still earn their keep? No. Every import site
was checked:

| File | Imports today | After |
| --- | --- | --- |
| `app/(authenticated)/posts/[id]/page.tsx` | `publishPost` | `publishContent` |
| `app/(authenticated)/galleries/[id]/page.tsx` | `publishGallery` | `publishContent` |
| `app/(authenticated)/admin/posts/[id]/edit/EditPostForm.tsx` | save/unpublish/cancel for both kinds, `SavePostState` | single actions, `SaveContentState` type from `lib/content-kind` |
| `components/PublishControls.tsx` | publish/schedule/cancel for both kinds | single actions; drop the now-unused `kind` prop and its pass-through in `app/(authenticated)/admin/page.tsx` |
| `components/DeletePostButton.tsx` | `deletePost`, `deleteGallery` | `deleteContent`; keeps `kind` for the noun in its confirm |
| `components/NewPostButton.tsx` | `createDraftPost`, `createDraftGallery` | same names from `lib/actions/content` |
| `components/PinGalleryButton.tsx` | `pinGallery`, `unpinGallery` | same names from `lib/actions/content` |
| `app/api/drafts/[id]/cleanup/route.ts` | `deleteIfEmptyDraft` | same name from `lib/actions/content` (keeps going through the action, so requireAuthor still runs) |
| `app/api/cron/publish-scheduled/route.ts`, `app/api/cron/digests/route.ts` | `publishDueContent` from `lib/publishing` | from `lib/content-lifecycle` |
| `EditPostSync.tsx`, `EditPostClient.tsx` | `getContentRevision` | unchanged |

Kind-specific create and redirect are the only real differences, and they
are two tiny exports (`createDraftPost`/`createDraftGallery`) plus the
module reading kind from the row. So `lib/actions/posts.ts` and
`lib/actions/galleries.ts` are deleted. This also removes four
`kind === "gallery" ? a : b` action pickers from client components.
Security: merging `publishPost` and `publishGallery` grants nothing new;
both were author-only and both already accepted any id.

**canView.** Both detail pages keep fetching session, row and media in
parallel and keep their own kind check (`post.kind !== "post"` gives
notFound, so a gallery id 404s under /posts/). The visibility line becomes
`if (!canViewContent(post, session.role)) notFound();`. The page still
calls `getSession()` itself; the helper only decides. Keep the pages'
"Independently re-verifies role here" comments.

The edit page's "View" link and the admin list's "View" link use
`publicPath(toContentKind(post.kind), post.id)`. No other link sites change
(spec non-goal).

### B4. What is deleted
- `lib/publishing.ts` (moved into `lib/content-lifecycle.ts`).
- `lib/actions/posts.ts`, `lib/actions/galleries.ts`.
- The duplicate path helpers, the second and third copies of the publish
  rule, and every `kind` parameter except `createDraft`'s.
- `PublishControls`' `kind` prop.

### B5. Tests
- No new tests. The parts that can break are covered by existing e2e:
  `post-visibility`, `gallery-visibility` (canView, kind 404s),
  `publish-notification-concurrency` (claim, revision gate, scheduled
  publish route), `edit-conflicts` (save path), `gallery-pinning`,
  `access-control` (actions still gated), `draft-cleanup-race`
  (deleteIfEmptyDraft through the route).
- The kind-from-row bug is fixed by construction: no caller can pass a
  kind any more. A test for "publishPost(galleryId)" would need an endpoint
  that no longer exists.
- Kept: all. Removed: none.

### B6. Risks
- `redirect()` throws a control-flow error. `createDraft`, `save` and
  `deleteContent` call it from the plain module; that's fine inside a
  Server Action's call stack (same as today, where content.ts's helpers
  redirect), but nothing may wrap those calls in a try/catch.
- `revalidatePath` from the cron route still works (it does today).
- `toContentKind` maps unknown kinds to post, exactly what today's
  `publicPath`/`listPath` ternaries did.
- A stale browser tab holds action ids for `publishPost` etc. After deploy
  those ids no longer exist; Next answers with its normal "Server Action
  not found" failure and a reload fixes it. Same as any deploy that
  renames an action.

### B6a. Deviations (as built)
- `save` reads the row's kind once more on the "no revision sent" early
  return (one extra SELECT on a path that is already a conflict), because
  that return happens before the UPDATE that would give it `RETURNING kind`.
- `setGalleryPinned` revalidates only when its UPDATE matched a row
  (`RETURNING id`; kind is "gallery" by its own WHERE).
- Wrappers in `lib/actions/content.ts` import `SaveContentState` as a type
  from `lib/content-kind` and do not re-export it; clients import it from
  `lib/content-kind` directly.
- `lib/content-lifecycle.ts` imports `parseScheduledAt` for `save`'s
  schedule intent, so input parsing lives in both the action
  (`scheduleContent`) and `save`, as it did before.
- `publishDueContent` sets `updated_at` with `sql\`now()\`` (database clock)
  as planned; the other writes keep `new Date()` as before.

### B7. Verification checklist
- `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run build`
- `npx playwright test tests/e2e/post-visibility.spec.ts tests/e2e/gallery-visibility.spec.ts tests/e2e/publish-notification-concurrency.spec.ts tests/e2e/edit-conflicts.spec.ts tests/e2e/gallery-pinning.spec.ts tests/e2e/access-control.spec.ts tests/e2e/draft-cleanup-race.spec.ts`
- Full `npm run test:e2e`
- `grep -rn "lib/actions/posts\|lib/actions/galleries\|lib/publishing\|ContentKind, id\|kind: ContentKind, id" app lib components` returns nothing
- `grep -n "^\"use server\"" lib/content-lifecycle.ts lib/content-kind.ts lib/media-attachments.ts` returns nothing
- Every export in `lib/actions/content.ts` starts with `await requireAuthor()`
- Browser check on `scripts/run-e2e-dev.sh`: publish a gallery from the
  admin list and from its preview page; it lands under /galleries and
  shows on the Galleries tab. Schedule and cancel a post from the admin
  list. Move a published post to drafts.
- Version bump: patch, 1.22.3

---

## Part C: Photo links move with the media order

### C1. Problem
Body links `[caption](photo:N)` are positional (`lib/photo-link.ts`). On a
reorder or remove, MediaManager calls `linkSync.remap`, and EditPostForm's
`remapLinks` rewrites the textarea and calls `submitSave({ requireDirty:
false })`. That save is skipped while another save is pending or the tab is
conflicted (`submitSave`'s guard), and it only exists for posts. Meanwhile
`reorderMedia`/`deleteMedia` change the media order in the DB right away.
So the stored body and the stored media order can disagree, and readers
see links on the wrong photo, until some later save happens to land.

### C2. Decision: server-side remap, positional links kept
The remap runs on the server, inside the same statement that reorders or
removes media. The body syntax doesn't change. Stable attachment-id links
were evaluated and are listed under spec section 9 item 1 (they change
what the author sees, and need a data rewrite).

### C3. Interface
In `lib/media.ts` (pure, client-importable), add:

```ts
// The outcome of a reorder or remove, as stored.
export interface MediaOrderChange {
  previousOrder: string[];  // attachment ids, as stored before this change
  order: string[];          // as stored after
  body: string;             // the stored body after (remapped if it had links)
  revision: number;         // posts.revision after
  basedOn: number;          // posts.revision this change read; equals revision when the body didn't change
}

// Requested order, made safe against the stored list: ids not attached are
// dropped, attached ids missing from the request keep their relative order
// at the end.
export function reconcileMediaOrder(current: string[], requested: string[]): string[];
```

In `lib/media-attachments.ts`:

```ts
export async function reorder(postId: string, requested: string[]): Promise<MediaOrderChange | null>;
export async function detach(postId: string, attachmentId: string): Promise<MediaOrderChange | null>;
```

Null means the post is gone. The Server Actions `reorderMedia` and
`deleteMedia` return what these return (they returned void before; the
client ignored it).

### C4. Server implementation
One private `changeOrder(postId, nextOrder: (current: string[]) => string[], removeId?: string)`:

1. Read, in parallel: `posts.body`, `posts.revision` for the post (none
   means return null), and the post's attachment ids ordered by
   `position, id`.
2. `order = nextOrder(current)`; for detach, `current.filter(id !== removeId)`
   (if `removeId` isn't attached, return a no-op change with
   `previousOrder = order = current`); for reorder,
   `reconcileMediaOrder(current, requested)`.
3. `{ body: next } = remapPhotoLinks(body, current, order)`;
   `bump = next !== body ? 1 : 0`.
4. Run one statement through `rawSql` (data-modifying CTEs; every
   sub-statement runs to completion and they share one snapshot):

   ```sql
   WITH gate AS (
     UPDATE posts
     SET body = ${next},
         revision = revision + ${bump},
         updated_at = CASE WHEN ${bump} = 1 THEN now() ELSE updated_at END
     WHERE id = ${postId} AND revision = ${revision}
     RETURNING revision
   ),
   moved AS (
     UPDATE post_media AS pm
     SET position = v.ord - 1
     FROM unnest(${order}::uuid[]) WITH ORDINALITY AS v(id, ord)
     WHERE pm.id = v.id AND pm.post_id = ${postId} AND EXISTS (SELECT 1 FROM gate)
   ),
   removed AS (
     DELETE FROM post_media
     WHERE id = ${removeId ?? null}::uuid AND post_id = ${postId} AND EXISTS (SELECT 1 FROM gate)
     RETURNING photo_id, video_id
   )
   SELECT (SELECT revision FROM gate) AS revision,
          (SELECT photo_id FROM removed) AS photo_id,
          (SELECT video_id FROM removed) AS video_id
   ```

   The `revision = ${revision}` match is the gate: if any save landed
   between step 1 and step 4, nothing in the statement writes. That keeps
   the remap from being computed against one body and applied over another.
5. Gate missed (`revision` is null): go back to step 1. At most 3 tries,
   then throw `new Error("Couldn't update the photo order, try again.")`
   (MediaManager's existing rollback and error display handle a throw).
6. Gate hit: for detach, `release` the removed photo/video (Part A's
   orphan cleanup). Return `{ previousOrder: current, order, body: next,
   revision, basedOn: revision read in step 1 }`.

`bump = 0` still runs the gate UPDATE (a no-op write that takes the row
lock), so a reorder never bumps the revision or `updated_at` unless the
body actually changed. That keeps 015's rule that media-only actions don't
cause conflicts, while a body change from a remap counts as a content save
(other tabs see the newer revision, and reload or warn, per 015).

Positions are rewritten 0..n-1 for the listed ids, like today's
`reorderMedia`. Detach doesn't compact positions, like today. No
`revalidatePath` in either, for the reason in `insertPhoto`'s comment (it
fights MediaManager's client-owned state).

`getPostMedia` in `lib/posts.ts` orders by `position` only. Add `id` as a
tie-break there too, so readers and `changeOrder` agree on what N means
even if two positions ever tie (they shouldn't). Invisible change.

The remap is kind-agnostic, so a gallery whose description has hand-typed
photo links now follows reorders too (spec section 9 item 4).

### C5. Client: the tab adopts the result
The tab may have unsaved typing when a reorder lands. Correct behavior:

- The server remaps only what is **stored** (the last saved body). It never
  sees or saves the tab's unsaved text; a reorder must not silently save a
  half-typed draft.
- The tab remaps its **own** text locally with the same pure
  `remapPhotoLinks`, immediately at drag/remove time (as today, so the
  insert-link picker's numbers stay right while the request is in flight).
- When the result arrives, if `change.basedOn` equals the tab's baseline
  revision and `change.previousOrder` equals the order the tab assumed, the
  tab adopts `change.body` (newline-normalized) and `change.revision` as
  its new baseline. Its unsaved text, already remapped, stays dirty and is
  autosaved against the adopted revision, with no conflict.
- If either differs, another device changed the post since this tab last
  synced. The tab doesn't adopt; it enters the conflict state ("This post
  was changed on another device...") with its remapped local text kept on
  screen. Its next save would be refused anyway; this just says so sooner.

To make the basedOn comparison reliable, the tab's own save and its own
media change must not overlap:

- A media change waits until no save is pending, then runs.
- While a media change is in flight, autosave skips (it retries on the
  next 10 s tick) and Save, Publish and Schedule are disabled (spec
  section 9 item 3).

Changes to `EditPostForm.tsx`:

- Replace the handle's `remapPhotoLinks(oldIds, newIds)` with two methods:
  - `remapLocal(oldIds, newIds)`: today's `remapLinks` minus the
    `submitSave` call.
  - `commitMediaChange(assumedOld: string[], run: () => Promise<MediaOrderChange | null>): Promise<void>`:
    awaits `waitForSaveIdle()`, increments `mediaOpsRef` and sets
    `mediaSyncing` state, awaits `run()`, adopts or marks conflicted as
    above, and in `finally` decrements and clears `mediaSyncing` at zero.
    Errors from `run()` propagate to the caller.
- `waitForSaveIdle()`: resolves immediately if `pendingRef.current` is
  false; otherwise pushes a resolver into a ref'd list that an effect
  flushes on the render where `pending` turns false (after the
  baseline-adjusting render, so the adopted revision is the post-save one).
  Read the baseline revision through `revisionRef` at adopt time, and use a
  functional `setBaseline`.
- New internal `mediaConflict` state, OR'd into `conflicted` alongside
  `state.conflict` and the `stale` prop.
- `submitSave` and `submitSchedule` also return early when
  `mediaOpsRef.current > 0`. The three buttons' `disabled` gains
  `|| mediaSyncing`.
- `remapLocal` and `commitMediaChange` work for galleries too: a gallery's
  revision can now be bumped by a remap, so its tab must adopt it.

Changes to `MediaManager.tsx`:

- `linkSync` becomes `mediaSync` with `{ linkedCaptions?, remapLocal,
  commitMediaChange }` and is passed for both kinds. `linkedCaptions` is
  passed only for posts, so a gallery's remove still shows no link warning
  (as today).
- `handleDragEnd`: after the optimistic `setMedia`, call
  `mediaSync.remapLocal(oldIds, newIds)`, then queue
  `mediaSync.commitMediaChange(oldIds, () => reorderMedia(postId, newIds))`
  on `mutationQueueRef`. The catch keeps today's tile rollback and its
  local `remapLocal(ids, arrayMove(ids, from, to))` inverse.
- `handleDelete`: same shape with `deleteMedia(postId, mediaId)`. On
  failure the server changed nothing, so the existing tile rollback and
  local inverse remap stay. Update the rollback comment: the removed
  photo's links turned to plain text locally only; the stored body is
  untouched on failure, and the next save writes the local text.

`EditPostClient.tsx` wires `mediaSync` from the form ref for both kinds.

### C5a. Deviations (as built)
- `commitMediaChange` increments `mediaOpsRef` and sets `mediaSyncing`
  BEFORE `waitForSaveIdle()`, not after, so autosave and Save skip from the
  first moment instead of leaving a gap between the wait resolving and the
  increment.
- The "same order the tab assumed" check is a prefix check: the stored
  `previousOrder` must start with `assumedOld`. An upload that landed
  between the drag and the server call only appends, renumbers no link, and
  would otherwise cause a false conflict.
- `syncState().pending` also reports true while a media change is in flight,
  so the freshness check (015) can't read the revision the server bumped for
  this tab's own remap as another device's save.
- `EditPostClient` always passes `mediaSync` (both kinds); `linkedCaptions`
  inside it is undefined for galleries. Its `commitMediaChange` runs `run()`
  directly if the form ref is somehow unset.
- e2e: the delete button is scoped to the sortable tile grid (as in
  media-attach.spec.ts), and test 3's second page waits for hydration before
  `fill`. As written, tests 2 and 3 fail on the old code (the stored body and
  the second tab keep the old numbers); test 1 passes on old code, as the
  plan expected.
- `package-lock.json` top-level version fields set to 1.22.4.
- Not done here: C013 browser check and C015 Thinker review.

### C6. What is deleted
- The `submitSave({ requireDirty: false })` call in `remapLinks`, and the
  "then saves right away" sentence in the handle's comment.
- `linkSync`'s `remap`.
- `lib/photo-link.ts`'s header comment changes from "the editor rewrites
  the numbers" to "the server rewrites the stored body in the same
  statement as the reorder or remove (lib/media-attachments.ts), and the
  editor applies the same remap to its unsaved text".

### C7. Tests
- **New unit** `tests/unit/media-order.test.ts` for `reconcileMediaOrder`:
  exact permutation passes through; unknown ids dropped; missing ids
  appended in stored order; duplicates in the request collapse to first;
  empty request returns current.
- **New e2e** `tests/e2e/media-body-remap.spec.ts`, two tests:
  1. Post with two fixture photos (`createTestPhoto` at positions 0 and 1)
     and body `See [first](photo:1) and [second](photo:2).` Author removes
     photo 1 (accept the confirm). Poll the DB until the body is
     `See first and [second](photo:1).` and the revision is 1. Then type
     in the body and click Save; "All changes saved" shows and no conflict
     banner. This is the self-conflict guard.
  2. Same setup, a second page on the same post. Remove photo 1 on page A.
     On page B (clean), dispatch `visibilitychange`; B's body shows the
     remapped text and "Updated with changes from another device."
  3. The drift bug itself (fails on today's code): pages A and B on the
     same post; B edits the body (keeping both links) and saves, so A's
     next save is refused; A saves a change and shows the conflict banner.
     A removes photo 1. Today A's follow-up save is skipped (conflicted)
     and the stored body keeps `photo:2` pointing past the end. After Part
     C, the stored body (B's text) is remapped in the same step.
  Test 1 may already pass on today's code (its client save usually lands);
  it guards the new path against self-conflicts. Test 3 is the
  fail-first test.
- Kept: `tests/unit/photo-link.test.ts` (remapPhotoLinks is now used by
  both server and client), `tests/e2e/edit-conflicts.spec.ts`. Removed:
  none.

### C8. Risks
- **Self-conflict** if the save/media serialization is wrong. The first
  e2e test is the guard; also check by hand with autosave firing during a
  drag (type, wait about 9 s, drag).
- **neon array parameters.** `${order}::uuid[]` relies on the Neon driver
  sending a JS array as a Postgres array. The e2e spec proves it; if it
  fails, pass a Postgres array literal string instead.
- **Two devices changing media in the same instant** can still interleave
  between step 1 and step 4 without a revision change (a pure media change
  doesn't bump). Out of scope (015 non-goal); the window is one round trip.
- **Uploads are unaffected.** Appending at the end never renumbers
  existing links, so attach paths don't touch the body.

### C9. Verification checklist
- `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run build`
- `npx playwright test tests/e2e/media-body-remap.spec.ts tests/e2e/edit-conflicts.spec.ts tests/e2e/media-attach.spec.ts`
- Full `npm run test:e2e`
- Browser check on `scripts/run-e2e-dev.sh`: drag-reorder by mouse and by
  keyboard with linked photos (preview tab shows links on the right
  photos; DB body matches); remove a linked photo (confirm wording
  unchanged); reorder with unsaved typing (text stays, renumbered, saves
  cleanly on the next autosave); reorder in a gallery (no link warning,
  saves work after)
- Version bump: patch, 1.22.4

---

## Part D: Edit session module

Planned against the post-C code.

### D1. Problem
The edit screen's state is spread over three components with mirrored refs:

- `EditPostForm` holds baseline, dirty, revision, pending, conflict, the
  photo-link undo snapshot and (after C) the media serialization, plus five
  mirrored refs (`dirtyRef`, `titleValueRef`, `pendingRef`,
  `conflictedRef`, `revisionRef`) so the autosave interval can read them,
  and an imperative handle so siblings can reach in.
- `EditPostClient` holds media, locations and the freshness check. Its
  "locations changed" test compares against what this mount loaded, not
  what was last saved, so after a saved location change the check shows
  the conflict banner instead of reloading quietly. (Confirmed in code:
  lines 69-77 and 107.)
- `EditPostSync` holds reload-in-place.

### D2. Interface
Pure module `lib/edit-session.ts` (no React):

```ts
export interface EditFields { title: string; body: string; locations: LocationValue[] }

export interface EditSessionState {
  current: EditFields;
  baseline: EditFields & { revision: number };
  conflict: null | { kind: "refused"; message: string } | { kind: "newer" };
  undo: { value: string; cursor: number } | null;  // one-shot photo-link undo
  mediaOps: number;                                 // media changes in flight (Part C)
  reloadTo: number | null;                          // freshness check decided to reload in place
}

export type EditSessionEvent =
  | { type: "titleTyped"; value: string }
  | { type: "bodyTyped"; value: string }                 // clears undo
  | { type: "photoLinkInserted"; value: string; undo: { value: string; cursor: number } }
  | { type: "photoLinkUndone" }
  | { type: "locationsChanged"; locations: LocationValue[] }
  | { type: "saveSettled"; result: SaveContentState }
  | { type: "mediaRemappedLocally"; oldIds: string[]; newIds: string[] }  // clears undo if body changed
  | { type: "mediaOpStarted" }
  | { type: "mediaOpSettled"; assumedOld: string[]; change: MediaOrderChange | null }
  | { type: "mediaOpFailed" }
  | { type: "freshnessChecked"; latest: number; pending: boolean }
  | { type: "reloadStarted" };

export function initEditSession(init: { title: string; body: string; locations: ParsedLocation[]; revision: number }): EditSessionState;
export function editSessionReducer(state: EditSessionState, event: EditSessionEvent): EditSessionState;
export function isDirty(state: EditSessionState): boolean;               // title (trimmed) or body, exactly as today
export function hasUnsavedLocations(state: EditSessionState): boolean;  // vs baseline, labels trimmed
export function isConflicted(state: EditSessionState, stale?: boolean): boolean;
```

Hook `app/(authenticated)/admin/posts/[id]/edit/useEditSession.ts`:

```ts
export function useEditSession(props): {
  state, dirty, conflicted, pending, mediaSyncing,
  formRef, formAction, textareaRef,
  setTitle, setBody, setLocations, insertPhotoLinkEdit, undoPhotoLink,
  submitSave, submitSchedule,
  mediaSync: { linkedCaptions, remapLocal, commitMediaChange },
}
```

The views become thin: `EditPostForm` renders fields and buttons from the
session and keeps only view state (tab, link picker open, which button was
clicked, keyboard). `EditPostClient` calls the hook and passes pieces down.

### D3. What moves behind the seam
Into the reducer (pure, tested):

- Baseline advance on `saveSettled` (today's "adjust state during
  rendering" block): advances only when `savedTitle` is present; body
  newline-normalized; revision from `savedRevision`; locations from the new
  `savedLocations` (below). A `conflict: true` result sets
  `{ kind: "refused", message: result.error }`. Keep that block's comments.
- `normalizeNewlines` and its comment move to `lib/edit-session.ts`.
- `isDirty`: `title.trim() !== baseline.title || body !== baseline.body`,
  unchanged. Still drives the leave-page guard, autosave and the "All
  changes saved" label. Locations are deliberately not part of it (spec
  section 9 item 2).
- `hasUnsavedLocations`: compares current locations to the baseline's,
  label trimmed, by latitude, longitude and label in order. This replaces
  `loadedLocationsKey`, and is the location fix: after a save, the
  baseline's locations are what was saved.
- The freshness decision (`freshnessChecked`): ignore when `pending`, when
  `mediaOps > 0`, or when `latest <= baseline.revision`. Otherwise
  `isDirty || hasUnsavedLocations` gives `conflict: { kind: "newer" }`,
  else `reloadTo: latest`.
- Part C's adopt rule (`mediaOpSettled`): if `change` is null, nothing; if
  `change.basedOn === baseline.revision` and `previousOrder` equals
  `assumedOld`, baseline body and revision adopt the change; otherwise
  `conflict: { kind: "newer" }`. `mediaOps` decrements in both settle
  events.
- Local remap (`mediaRemappedLocally`) via `remapPhotoLinks` on
  `current.body`.
- Undo snapshot set/clear rules from today's `pendingUndo`.

Into the hook (React glue, not unit-tested):

- `useReducer(editSessionReducer, props, initEditSession)`.
- `useActionState(saveOrPublishContent.bind(null, postId))`; an effect (or
  the same "adjust during render" guard used today) dispatches
  `saveSettled` once per new action state.
- **One** `latestRef` holding `{ state, pending }`, updated in an effect,
  replacing the five mirrored refs. The autosave interval and the
  visibility listener read it.
- Autosave interval, `submitSave`, `submitSchedule` (same guards as today
  plus `mediaOps > 0`).
- The visibility/pageshow listener: on visible, read `latestRef`, call
  `getContentRevision`, then dispatch `freshnessChecked` with the fresh
  `pending`. An effect watching `state.reloadTo` calls
  `onLoadLatest(reloadTo)` and dispatches `reloadStarted`.
- `waitForSaveIdle` and `commitMediaChange` from Part C.
- `useUnsavedChangesGuard(dirty)`.
- `insertPhotoLinkEdit`: the text-splicing part of `insertPhotoLink`
  (padding rules and caption selection) stays in the form, which owns the
  DOM focus and tab switch; it dispatches `photoLinkInserted`. The handle
  `EditPostFormHandle` keeps only `insertPhotoLink`, used by MediaManager's
  tile button.

`EditPostSync` keeps doing the remount (a key bump is the simplest correct
reset of all local state); it does not change.

Server tweak for locations: `save` in `lib/content-lifecycle.ts` adds
`savedLocations: ParsedLocation[]` (the parsed list it just wrote) to every
result that has `savedTitle`, including the schedule-error result.
`SaveContentState` in `lib/content-kind.ts` gains the optional field.

Move `LocationValue` from `LocationPicker.tsx` to `lib/location.ts` (pure)
and re-export it from `LocationPicker.tsx` with `export type { LocationValue }`
so existing imports keep working. `lib/edit-session.ts` imports it from
`lib/location`.

### D4. What is deleted
- The five mirrored refs and their sync effect in `EditPostForm`.
- `syncState`, `linkedCaptions`, `remapLocal`, `commitMediaChange` from
  `EditPostFormHandle` (they come from the hook now).
- `loadedLocationsKey`, `locationsKeyRef`, the `stale` state and the
  visibility effect in `EditPostClient`.
- `EditPostForm`'s `stale` prop and `baseline`/`lastSeenState` state.

### D5. Tests
- **New unit** `tests/unit/edit-session.test.ts`:
  - typing changes `isDirty`; whitespace-only title change isn't dirty
  - successful `saveSettled` advances title, body (CRLF normalized),
    revision and locations; a failed one (no `savedTitle`) keeps the
    baseline; `conflict: true` sets a refused conflict with its message
  - freshness: `latest <= revision` does nothing; newer and clean sets
    `reloadTo`; newer and dirty sets conflict; newer with an unsaved
    location sets conflict; **newer after a saved location change sets
    `reloadTo`** (the fix); ignored while `pending` or `mediaOps > 0`
  - `mediaOpSettled` adopts when `basedOn` and order match, conflicts when
    either differs, does nothing for null; `mediaOps` counts back to 0
  - `mediaRemappedLocally` renumbers the dirty body and clears undo only if
    the body changed
  - `photoLinkInserted` then `photoLinkUndone` restores the body;
    `bodyTyped` clears undo
- Kept: `edit-conflicts`, `media-body-remap`, `photo-link` unit tests,
  `location-validation` unit tests. Removed: none.

### D5a. Deviations (as built)
- `isConflicted(state)` takes no `stale` argument: the `stale` flag no longer
  exists, since a "newer" conflict lives in `state.conflict`.
- Conflict precedence: a refused save's message is never downgraded to
  "newer" by a later freshness check or media conflict. A successful
  `saveSettled` clears a refused conflict (as the old per-result
  `state.conflict` did) and leaves a "newer" one.
- `useEditSession` returns `actionState` too (for `FormError`'s message) and
  `submitSchedule` returns whether a submission started, so the form sets its
  "schedule" button label only when it did (as before, when the guards passed).
- `mediaOpSettled` uses the prefix check from C5a (`previousOrder` starts with
  `assumedOld`), not strict equality as D3 words it.
- `remapLocal` dispatches under `flushSync`, as the old handle did.
- The textarea ref and form ref live in the hook (returned as `textareaRef`,
  `formRef`); `EditPostForm` no longer has any `useRef`.
- `latestRef` is synced in an effect, so a `mediaOpStarted` dispatch is seen
  by autosave one commit later than the old synchronous `mediaOpsRef`. The
  media change is dispatched before the wait, in the same event, so the gap
  is one render, not a window an autosave tick can realistically hit.
- D010 (browser check) and D012 (Thinker review) not done by the build seat.
- `package-lock.json` top-level version fields set to 1.22.5.

### D6. Risks
- Timing of `saveSettled` vs. `pending`: React commits the new action state
  and `pending = false` in the same render. Dispatching `saveSettled` from
  an effect means one extra render where `pending` is false but the
  baseline is old. `waitForSaveIdle` and the freshness check must read the
  baseline after `saveSettled` is applied. Simplest: keep today's
  "adjust state during rendering" guard (compare against the last seen
  action state) and dispatch from render, which React allows for a
  component's own reducer. Note it in a comment.
- `skipNotification` stays an uncontrolled checkbox read from the DOM by
  `new FormData(form)`. Don't pull it into the session.
- Behavior must be identical except the location fix. Re-run the
  edit-conflicts e2e and click through by hand.

### D7. Verification checklist
- `npm run lint`, `npm test` (new edit-session tests pass), `npx tsc --noEmit`, `npm run build`
- `npx playwright test tests/e2e/edit-conflicts.spec.ts tests/e2e/media-body-remap.spec.ts tests/e2e/publish-notification-concurrency.spec.ts tests/e2e/draft-cleanup-race.spec.ts`
- Full `npm run test:e2e`
- `grep -n "useRef" "app/(authenticated)/admin/posts/[id]/edit/EditPostForm.tsx"` shows only DOM refs
- Browser check on `scripts/run-e2e-dev.sh`: autosave after 10 s of
  typing; leave-page warning when dirty; "All changes saved"; Save,
  Publish, Schedule, Move to drafts; photo-link insert and Ctrl+Z undo;
  conflict banner and Load latest version across two tabs; move a pin,
  Save, change the post in a second tab, return to the first: it reloads
  quietly (the fix); move a pin without saving and do the same: banner
- Version bump: patch, 1.22.5
