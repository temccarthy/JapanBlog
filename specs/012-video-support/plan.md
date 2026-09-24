# Plan: Video Support

Technical plan for [spec.md](spec.md). Generalizes the photo-only media
model shipped in [001-japan-blog-mvp](../001-japan-blog-mvp/spec.md) and
reshaped by [010-galleries/plan.md](../010-galleries/plan.md) §1b — that
plan's `post_photos` join table and its reference-counted Photo lifetime
are the things this one extends, not replaces. See
[constitution.md](../constitution.md) for the cross-cutting principles
this plan is answerable to.

## 1. Schema — `post_photos` becomes `post_media`, plus a `videos` table

A post's ordered media list has to live in **one** table with **one**
`position` namespace. Two parallel tables (`post_photos` +
`post_videos`) merged at read time would mean every reorder writes to
both and every read trusts that two independently-written position
sequences interleave correctly — exactly the drift 011 §1 refused when it
declined a second "which one is first" flag.

```ts
// lib/db/schema.ts — new
export const videos = pgTable("videos", {
  id: uuid("id").primaryKey().defaultRandom(),
  youtubeId: text("youtube_id").notNull().unique(),
});

// lib/db/schema.ts — post_photos, generalized
export const postMedia = pgTable("post_media", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: text("post_id")
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" }),
  // Exactly one of these is set. Which one is set IS the item's type —
  // there is deliberately no `kind` column: a third field saying
  // "photo"/"video" alongside two nullable FKs is a second source of
  // truth that can disagree with them (011 §1's reasoning).
  photoId: uuid("photo_id").references(() => photos.id),
  videoId: uuid("video_id").references(() => videos.id),
  position: integer("position").notNull(),
});
```

Notes on the shape:

- **`videos` mirrors `photos` exactly**, with `youtubeId` playing
  `contentHash`'s role: unique, so adding the same video to a second post
  reuses the same row rather than storing it twice, and so
  "the same video in two posts" is one entity rather than two strings
  that happen to match. A Video holds no bytes, so unlike a Photo it has
  nothing to clean up in Blob — but it is still reference-counted the
  same way (§3), so `videos` can't accumulate rows nothing points at.
- **No `NOT NULL` and no CHECK constraint** enforcing "exactly one of
  photoId/videoId". `lib/db/schema.ts` has no precedent for DB-level
  CHECK constraints or `pgEnum` (see its `subscriptions.frequency`
  comment), and this increment isn't the place to introduce one. The
  invariant is carried by `lib/actions/media.ts` being the only writer,
  and by the read helper (§2) returning a discriminated union that
  drops — loudly — any row satisfying neither branch.
- **`onDelete: "cascade"` on `postId`, none on `photoId`/`videoId`** —
  unchanged from `post_photos`. A Photo or Video outliving any one post
  is the point; orphan cleanup is app-level reference counting (§3).

### Migration (the one genuinely risky step)

Spec §5 requires every existing post's photos to stay in exactly the
order they're in today, with no author action. A **rename** gives that for
free — the rows, their `position` values, and their FKs are never
touched. `npx drizzle-kit generate` will not infer the rename; it will
emit `DROP TABLE post_photos` + `CREATE TABLE post_media`, which throws
every attachment away. **The generated SQL has to be hand-edited** down
to:

```sql
CREATE TABLE "videos" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "youtube_id" text NOT NULL,
  CONSTRAINT "videos_youtube_id_unique" UNIQUE("youtube_id")
);

ALTER TABLE "post_photos" RENAME TO "post_media";
ALTER TABLE "post_media" ALTER COLUMN "photo_id" DROP NOT NULL;
ALTER TABLE "post_media" ADD COLUMN "video_id" uuid
  REFERENCES "videos"("id");
```

Hand-editing a generated migration has precedent here (011 §1's
data-carry-over). Verification is not a row count — a rename can't lose
rows — but an **order checksum**: the sorted list of
`(post_id, position, photo_id)` triples must be byte-identical before and
after, checked against the E2E branch first, then production.

Postgres carries the old constraint/index names through a table rename.
They keep working; Drizzle's snapshot is what matters for future
`generate` runs, so the edited migration is applied and the snapshot
regenerated from it rather than the other way round.

## 2. Reading — one media list, one still-image accessor

`lib/posts.ts`'s two photo helpers become media helpers with the same
shapes, and a new `lib/media.ts` holds the type and the pure
still-image logic (no DB, so the email senders and Server Components can
both import it):

```ts
// lib/media.ts
export type MediaItem =
  | { type: "photo"; id: string; photoId: string;
      blobUrl: string; thumbUrl: string | null; position: number }
  | { type: "video"; id: string; videoId: string;
      youtubeId: string; position: number };
```

`id` here is the **`post_media` row's** id, not the photo's or the
video's — it is the attachment, which is what the editor's drag-and-drop,
reorder and delete now key on (§4). Today's code keys on `photos.id`,
which works only because a photo can't be attached to the same post
twice; the attachment id is the honest key and removes that unstated
assumption.

```ts
// lib/posts.ts — replaces getPostPhotos
getPostMedia(postId: string): Promise<MediaItem[]>
// left-joins photos and videos, orderBy(asc(postMedia.position))

// lib/posts.ts — replaces getRepresentativePhotosByPost
getRepresentativeMediaByPost(postIds: string[]): Promise<{
  mediaByPost: Map<string, MediaItem>;
  countByPost: Map<string, number>;
}>
```

Both keep their existing batched, no-N+1 contract verbatim; only the
select list and the row-to-item mapping change. Every call site
(`app/(authenticated)/page.tsx`, `galleries/page.tsx`, `admin/page.tsx`,
`posts/[id]/page.tsx`, `galleries/[id]/page.tsx`, the edit page,
`lib/notifications.ts`, `lib/digest-send.ts`) is a mechanical rename plus
a still-URL call.

`getTotalPhotoCount` stays photos-only — it backs the admin "Total
photos" stat, which is about stored blobs, and a YouTube link isn't one.

### The still image, and why it is proxied

A video's still is `https://i.ytimg.com/vi/<id>/<size>.jpg`. Pointing the
reader's browser straight at it would break spec §8's "opening a post
that contains a video makes no request to YouTube" the moment that video
is the post's first item and its still is the hero. So the site serves
stills from its own origin:

**`app/api/video-still/[youtubeId]/route.ts`** — validates the id against
the same 11-character pattern `parseYouTubeId` uses, fetches
`maxresdefault.jpg` server-side and falls back to `hqdefault.jpg` (which
YouTube guarantees for every video) if that 404s, streams the bytes back
with `Cache-Control: public, max-age=31536000, immutable` (a given
video's thumbnail is stable), and returns 404 if both fail. One
invocation per still per cache-miss, on free-tier terms.

This route sits behind `proxy.ts`'s gate like everything else. It buys
three things at once: the reader contacts only this site, the
maxres/hqdefault fallback happens once server-side instead of as a
per-image client-side error chain, and — because the URL is same-origin —
`next.config.ts` needs no new `remotePatterns` entry at all.

**Emails are the deliberate exception.** A mail client has no session, so
a gated route can't work there; `lib/notifications.ts` and
`lib/digest-send.ts` put `https://i.ytimg.com/vi/<id>/hqdefault.jpg` in
the message directly. That is honest rather than inconsistent: an email
client fetching a remote image is already a third-party fetch the reader
opted into, and the alternative — an ungated route on this site that
proxies arbitrary `i.ytimg.com` paths — is a small SSRF-shaped surface
bought for no real privacy gain.

**`components/VideoStill.tsx`** is the one client component that renders
a still: the proxied `<Image unoptimized>` plus the play badge, with
`onError` falling back to `placeholderGradientFor(seed)` so a still that
can't be fetched (YouTube down, video deleted) is a placeholder and never
a broken image (spec §5).

## 3. Reference counting — `photo-refs.ts` becomes `media-refs.ts`

`derefPhotos` keeps its body unchanged except for reading `post_media`
instead of `post_photos`, and gains a sibling:

```ts
// lib/actions/media-refs.ts
export async function derefVideos(videoIds: string[])
```

Same shape — find which of these are still referenced by any
`post_media` row, delete the rest from `videos` — minus the Blob
deletion, since a Video owns no bytes. Both are called from
`deleteMedia` (§4) and from `deleteContent`, whose existing
"collect referenced photoIds, delete the post, then deref" sequence in
`lib/actions/content.ts` gains the videoIds alongside.

`isStillEmptyDraft` in the same file switches its "does this draft have
any photo" probe to `post_media` — a pasted video is real,
deliberately-added content and must keep a draft alive exactly as a
photo does.

## 4. Author editing — `PhotoManager` becomes `MediaManager`

`lib/actions/photos.ts` is renamed **`lib/actions/media.ts`**, because
three of its five functions are no longer photo-specific:

- `attachAtNextPosition(postId, { photoId } | { videoId })` — the same
  single-statement `COALESCE(MAX(position), -1) + 1` insert, generalized
  over which FK column it sets. Its race-avoidance property is unchanged.
- **`attachVideo(postId, rawUrl)`** (new) — `requireAuthor()`, then
  `parseYouTubeId(rawUrl)` server-side (the client's own check is for
  immediate feedback, never the authority), throwing a plain
  "That doesn't look like a YouTube video link." on null. Inserts into
  `videos` and, on a `23505` unique violation, selects the existing row
  instead — the identical race-losing path `insertPhoto` already uses for
  `contentHash`. Returns the new `MediaItem`.
- **`reorderMedia(postId, orderedMediaIds)`** and
  **`deleteMedia(postId, mediaId)`** replace `reorderPhotos`/
  `deletePhoto`, keyed on the `post_media` row id (§2). `deleteMedia`
  reads the row first so it knows whether to `derefPhotos` or
  `derefVideos` after removing it.
- `insertPhoto`, `attachExistingPhoto`, `findPhotoByHash` and
  `fetchPostsForPicker` are unchanged apart from returning a `MediaItem`
  and writing to the renamed table.

**`MediaManager.tsx`** (renamed from `PhotoManager.tsx`) keeps its whole
mechanism — the two-chain concurrency design (`mutationQueueRef` for
serialized DB writes, `insertTurnRef` for selection-order inserts), the
optimistic-update-with-rollback pattern, the dnd-kit setup with its fixed
`id="photo-manager-dnd"` — and changes in four narrow places:

- `photos`/`setPhotos` become `media`/`setMedia` over `MediaItem[]`;
  `SortableContext` items and every rollback lookup key on the
  attachment id.
- `SortablePhoto` branches on `item.type`: a photo renders `PostImage` as
  today; a video renders `VideoStill`, so the grid reads as one ordered
  list of tiles with the video visibly a video.
- A new **"Add video"** row below "Add photos": a text input, an Add
  button, and inline validation. `parseYouTubeId` runs on the pasted
  value first, so a Google Photos link is refused before any network call
  (spec §4's scenario) with "That doesn't look like a YouTube video
  link."; on success the `attachVideo` call is queued through the same
  `mutationQueueRef` as every other insert, so it can't race the position
  math.
- The `[caption](photo:N)` helper text stays as-is. The scheme keeps its
  `photo:` name for backwards compatibility with every post body already
  written, and `N` now indexes the merged media list — which is why
  existing bodies keep resolving correctly (their posts are all-photo,
  and §1's rename preserves order exactly).

`EditPostClient.tsx` renames its state and prop pass-through to match;
`lib/sanitize.tsx`'s `MarkdownPhoto` becomes `MarkdownMedia`, and its
hover preview renders a video's still where it renders a photo's
`blobUrl`.

## 5. Reader playback — `components/VideoSlide.tsx`

This is the only genuinely new mechanism in the feature.

**Why the IFrame Player API and not a plain `<iframe>`.** Spec §5 requires
noticing at play time that a video has been deleted, made private, or had
embedding disabled, and replacing it with the site's own message. A bare
embed iframe reports nothing; the API's `onError` (codes 2, 5, 100, 101,
150) is the only way to know. It also supplies the mute/unmute and
play/pause control §5 needs, and its `onStateChange` is what tells the
still overlay when to get out of the way.

**`lib/youtube.ts`** (pure, unit-tested):

```ts
parseYouTubeId(input: string): string | null   // the three URL forms
youtubeStillUrl(id: string): string            // i.ytimg.com, for email
```

`parseYouTubeId` trims, parses with `URL`, accepts `youtube.com` /
`www.` / `m.` / `youtube-nocookie.com` `watch?v=`, `youtu.be/<id>`,
`/shorts/<id>` and `/embed/<id>`, ignores every other query parameter,
and requires the extracted id to match `/^[A-Za-z0-9_-]{11}$/`. Anything
else — a Google Photos link, a bare playlist URL, a `watch` URL with no
`v` — returns null.

**`lib/youtube-api.ts`** — `loadYouTubeApi(): Promise<YT>`, a
module-level singleton promise that injects
`https://www.youtube.com/iframe_api` once and resolves from the global
`onYouTubeIframeAPIReady` callback (a single global, so the module has to
own it). **Nothing imports this at module scope**; `VideoSlide` calls it
only when it is about to mount a player, which is what keeps the script
itself off the page for a reader who never swipes to a video.

**`VideoSlide`** props: `{ youtubeId, seed, active, allowSound }`.

- It renders `VideoStill` before the video has ever started playing —
  while the player is loading, and while autoplay hasn't taken yet — and
  on error. Once playback has started once, the still stops covering the
  player for the rest of that mount, including across a later pause:
  YouTube's own paused frame and controls show through, ordinary
  video-player behavior rather than reverting to a thumbnail on every
  pause. The still sits in the same `aspect-video` box the player will
  occupy, centered in the slide, so mounting the player swaps one element
  for another of identical geometry: no layout shift, and never a blank or
  frozen frame before that first play (spec §5, §6).
- The player mounts **only while `active` is true** — not for
  SwipeableStage's neighbor slides. Spec §5 allows "on, or moving toward";
  restricting it to "on" is strictly stronger and is what makes §8's
  "no request to YouTube without swiping to it" literally true.
  Deactivating unmounts and destroys the player, which is also the entire
  mechanism behind "never more than one video playing at a time" — there
  is never more than one player in existence, so no cross-component
  registry is needed.
- Player options: `host: "https://www.youtube-nocookie.com"` (the
  privacy-enhanced embed spec §5 requires), `playerVars: { playsinline:
  1, rel: 0, modestbranding: 1, controls: 1 }` — `controls: 1` because
  §5 requires the reader be able to pause, scrub, and go fullscreen, and
  YouTube's own controls are the ones that do all three correctly.
- **Autoplay**: `onReady` calls `mute()` then `playVideo()`. Muted
  autoplay is the only kind browsers reliably allow, which is also what
  §5 wants inline. If the state never reaches PLAYING, the still and its
  play control simply stay up and a tap plays it — the refused-autoplay
  case needs no special code path, only the still that was already there.
- **Reduced motion**: `matchMedia("(prefers-reduced-motion: reduce)")`
  matching suppresses the automatic mount entirely. The still with its
  play control is the whole experience until the reader presses it, and
  that press is itself the user gesture that starts playback.
- **Sound**: `allowSound` is false for every inline carousel and true only
  in the fullscreen lightbox. The player always starts muted; when
  `allowSound` is set and `lib/video-sound.ts`'s
  `hasUnmutedThisVisit()` is true, `onReady` calls `unMute()` immediately
  after play starts — unmuting an already-playing muted player is what
  browsers permit, where starting unmuted is not. `lib/video-sound.ts` is
  a two-function sessionStorage wrapper (`hasUnmutedThisVisit` /
  `rememberUnmuted`), try/catch'd, defaulting to muted if storage is
  unavailable; sessionStorage rather than a module variable so "the rest
  of this visit" survives a reload in the same tab.
- **The unmute control** is rendered by the lightbox, not by YouTube's
  chrome: a 44px (`size-11`) button in the corner, in the same visual
  language as the existing close button, absolutely positioned above the
  iframe. On press it calls `unMute()` and `rememberUnmuted()`. It is
  ours rather than the embed's because §5 asks for a clearly visible,
  touch-sized control, and the embed's own mute toggle is a small
  desktop-shaped affordance.
- **Unavailable video**: `onError` swaps the still for the site's own
  card — a neutral tile reading "This video is no longer available",
  styled like the rest of the site. The surrounding media list is
  untouched, so the post keeps working in order around it (spec §5).

## 6. Carousel, lightbox, grid

**`PhotoCarousel` → `MediaCarousel`**, **`PhotoLightbox` →
`MediaLightbox`**, **`GalleryPhotoGrid` → `GalleryMediaGrid`**,
**`PhotoCountBadge` → `MediaCountBadge`**. `SwipeableStage` is untouched
— it already knows nothing about what a slide contains, which is exactly
why it survives this feature unmodified.

- `MediaCarousel.renderSlide` branches on `item.type`. A photo keeps
  today's zoom-in button and `PostImage`. A video renders `VideoSlide`
  with `active={i === index}`, `allowSound={false}`, and
  `interactive={false}` — the main post area isn't a video player of its
  own, only a preview of one: it autoplays muted like any other slide, but
  has no YouTube controls and isn't tappable to pause/seek. The active
  slide is wrapped in the same "open the lightbox on click" button the
  active photo slide uses; `VideoSlide`'s own root goes
  `pointer-events-none` when `interactive` is false, so that tap reaches
  the wrapping button (and `SwipeableStage`'s drag handling) instead of
  the iframe underneath.
- `VideoSlide`'s `interactive` prop also gates the embed's own chrome
  (`playerVars.controls`) and its tap-to-resume affordance on the
  still — both make sense only where a reader can actually interact with
  the player, i.e. the lightbox.
- `MediaLightbox` passes `allowSound` and `interactive` through and skips
  zoom/pan entirely for a video slide (`dragEnabled` stays on; the zoom
  pointer handlers attach only to photo slides). The click-through
  prev/next arrow buttons are hidden entirely (not just repositioned)
  while a video is the active slide — they sit close enough to YouTube's
  own hover controls (seek bar, volume, fullscreen) that a click meant for
  the player could land on one of ours instead and navigate away from the
  video the reader is trying to watch. Keyboard ArrowLeft/ArrowRight still
  navigates regardless of active-item type — a keypress isn't the same
  accidental-click risk the buttons are.
- **Known limitation, stated rather than papered over — lightbox only**:
  a touch that lands inside the (interactive) iframe there is consumed by
  YouTube and never reaches `SwipeableStage`, so a reader cannot swipe off
  a video by dragging across the player itself, and — per the point above
  — the click arrows are hidden for a video slide rather than overlapping
  its controls. On a phone the `aspect-video` player leaves real,
  touch-receiving bands above and below it inside the slide, which is the
  one remaining way to swipe off a video there. There is no way to capture
  touches over a cross-origin iframe, so this is a constraint of the
  approach, not something left undone. The inline carousel doesn't have
  this problem at all — `interactive={false}` there means the iframe
  never receives pointer events in the first place, so every touch
  already reaches `SwipeableStage` normally.
- A cross-origin iframe's own keydown events are invisible to any
  parent-page listener while it holds focus — once a reader has ever
  clicked into the lightbox's (interactive) player, the page's own
  Escape-to-close listener would otherwise go silent for good. `VideoSlide`
  reclaims focus (`player.getIframe()?.blur()`) the moment playback state
  goes to PAUSED or ENDED, which is the one moment it's safe to take focus
  back without interrupting active use.
- `MediaCountBadge` keeps its `ImageIcon` deliberately: spec §5 asks for
  one number covering everything in the list, not a per-type breakdown,
  and swapping the icon by composition would be a second thing to
  reason about for no reader benefit.
- Every place a representative still is rendered — the featured hero and
  the grid rows on `app/(authenticated)/page.tsx`, the galleries list,
  the admin list, the editor grid — branches once on `item.type` and
  renders `VideoStill` instead of `PostImage`. Spec §5's "use a video's
  still when it is the first item, rather than skipping to the first
  photo" falls out for free: `getRepresentativeMediaByPost` returns the
  lowest-position item whatever it is.

## 7. About page

`app/(authenticated)/about/page.tsx`'s `aboutContent` gains a sentence,
in the author's own voice, stating that posts can contain YouTube videos
and that watching one is visible to YouTube. This is a functional
requirement (spec §5), not a footnote: alongside not loading the player
until it's wanted, it is one of the only two things that actually reduce
reader exposure here.

## 8. What deliberately does not change

- `SwipeableStage.tsx`, `PostImage.tsx`, `placeholderGradient.ts`,
  `next.config.ts` (the proxied still is same-origin, §2).
- No new npm dependency. The IFrame API is a script tag, not a package.
- The `photo:N` link scheme in post bodies (§4).
- `getTotalPhotoCount` and the admin "Total photos" stat (§2).
- The gallery photo picker (`PhotoPicker.tsx`) stays photo-only. Pulling
  a video in from another post is not in spec §5, and pasting the link
  again costs the author nothing.

## 9. Testing

Per constitution principle 5 (targeted testing):

- **Unit (Vitest)**: `tests/unit/youtube.test.ts` against
  `parseYouTubeId` — all three URL forms plus `/embed/`, surrounding
  whitespace, extra query parameters, `m.` and `www.` hosts, and the
  rejections: a Google Photos share link, a `watch` URL with no `v`, a
  playlist-only URL, a bare 11-character string, and an id with an
  out-of-alphabet character. This is the boundary the server can't trust
  the client on, and it is the only pure logic the feature adds.
- **Migration**: the `(post_id, position, photo_id)` order checksum,
  before and after, on the E2E branch first, then production (§1).
- **Manual, via `scripts/run-e2e-dev.sh`** (real browser against the
  throwaway branch), covering spec §8 directly:
  - photo / video / photo in that order, swiped through on a phone
    viewport and on desktop;
  - autoplay muted on reaching the video, paused on leaving;
  - unmute fullscreen, next fullscreen video still has sound, back to
    the timeline and an inline carousel makes none;
  - DevTools network filtered to `youtube|ytimg` on a post whose video
    is not the first item: zero requests until the swipe;
  - a deliberately invalid 11-character id, to see the site's own
    "no longer available" card rather than YouTube's;
  - reduced motion forced on, confirming the still and its play control
    are the whole experience and the control works;
  - a `/shorts/` link (vertical footage) for the letterboxing and the
    no-layout-shift check.
- **E2E (Playwright)**: no video-specific spec. The suite covers
  security-critical paths, and nothing here is one; it runs as a
  regression check only.
