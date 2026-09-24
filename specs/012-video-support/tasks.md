# Tasks: Video Support

Derived from [plan.md](plan.md) and [spec.md](spec.md). `[P]` marks tasks
that touch disjoint files and can be done in any order relative to other
`[P]` tasks in the same phase — everything else is sequential as listed.

## Phase 1: Schema + migration

- [x] T001 `lib/db/schema.ts` — add the `videos` table (`youtubeId`
      notNull + unique), rename `postPhotos` to `postMedia`, make its
      `photoId` nullable and add a nullable `videoId` FK. No `kind`
      column (plan §1).
- [x] T002 `npx drizzle-kit generate`, then **hand-edit the generated SQL**
      down to `CREATE TABLE videos` + `ALTER TABLE post_photos RENAME TO
      post_media` + the two column changes — the generated DROP/CREATE
      pair would throw every existing attachment away (plan §1). Nothing
      is applied yet.
- [x] T003 Capture the `(post_id, position, photo_id)` order checksum on
      the E2E branch, apply the migration there, and confirm the checksum
      is unchanged (plan §1, §9). Production is applied at T023, not here.

## Phase 2: Pure logic + still proxy

Independent of Phase 1.

- [x] T004 [P] `lib/youtube.ts` — `parseYouTubeId` (watch / youtu.be /
      shorts / embed, `www.`/`m.`/nocookie hosts, whitespace and extra
      params tolerated, id must match `/^[A-Za-z0-9_-]{11}$/`) and
      `youtubeStillUrl` (plan §5).
- [x] T005 [P] `tests/unit/youtube.test.ts` — the accepted forms and the
      rejections, Google Photos link included (plan §9).
- [x] T006 [P] `lib/media.ts` — the `MediaItem` discriminated union, keyed
      on the `post_media` row id (plan §2).
- [x] T007 [P] `app/api/video-still/[youtubeId]/route.ts` — validate the
      id, fetch `maxresdefault.jpg` server-side falling back to
      `hqdefault.jpg`, stream it back immutable-cached, 404 if both fail
      (plan §2).
- [x] T008 [P] `components/VideoStill.tsx` — the proxied still plus the
      play badge, `onError` falling back to `placeholderGradientFor(seed)`
      (plan §2).

## Phase 3: Read path

Depends on Phases 1 and 2.

- [x] T009 `lib/posts.ts` — `getPostMedia` (left-joins `photos` and
      `videos`, ordered by position) replacing `getPostPhotos`, and
      `getRepresentativeMediaByPost` replacing
      `getRepresentativePhotosByPost`, both keeping their existing
      batched shape (plan §2).
- [x] T010 [P] `app/(authenticated)/posts/[id]/page.tsx`,
      `galleries/[id]/page.tsx`, and
      `admin/posts/[id]/edit/page.tsx` — call `getPostMedia` and pass
      media down (plan §2).
- [x] T011 [P] `app/(authenticated)/page.tsx`, `galleries/page.tsx`,
      `admin/page.tsx` — call `getRepresentativeMediaByPost` and branch
      once on `item.type` to render `VideoStill` instead of `PostImage`
      (plan §6).
- [x] T012 [P] `lib/notifications.ts` and `lib/digest-send.ts` — same
      rename, with a video's still taken from `youtubeStillUrl` (the
      direct `i.ytimg.com` URL, not the gated proxy — plan §2).

## Phase 4: Write path

Depends on Phase 1. Independent of Phase 3.

- [x] T013 `lib/actions/photo-refs.ts` → `lib/actions/media-refs.ts` —
      `derefPhotos` reads `post_media`; add `derefVideos` (same shape, no
      Blob deletion) (plan §3).
- [x] T014 `lib/actions/photos.ts` → `lib/actions/media.ts` —
      generalize `attachAtNextPosition` over which FK it sets; add
      `attachVideo` (server-side `parseYouTubeId`, `23505`-tolerant
      insert into `videos`); replace `reorderPhotos`/`deletePhoto` with
      `reorderMedia`/`deleteMedia` keyed on the `post_media` row id,
      `deleteMedia` deref'ing whichever side the row pointed at (plan §4).
- [x] T015 `lib/actions/content.ts` — `deleteContent` collects referenced
      video ids alongside photo ids and defers both; `isStillEmptyDraft`
      probes `post_media`, so a pasted video keeps a draft alive (plan §3).

## Phase 5: Editor UI

Depends on Phase 4 (the actions) and Phase 3 (the data it loads).

- [x] T016 `PhotoManager.tsx` → `MediaManager.tsx` — state over
      `MediaItem[]` keyed on the attachment id, tiles branching on
      `item.type`, and an "Add video" input whose paste-time
      `parseYouTubeId` check refuses a non-YouTube link inline before any
      network call, queued through the existing `mutationQueueRef`
      (plan §4).
- [x] T017 `EditPostClient.tsx` — rename the state and prop
      pass-through; `lib/sanitize.tsx`'s `MarkdownPhoto` becomes
      `MarkdownMedia` and its hover preview renders a video's still
      (plan §4).

## Phase 6: Playback

Depends on Phase 2. Independent of Phases 4–5.

- [x] T018 [P] `lib/youtube-api.ts` — singleton lazy loader for the
      IFrame API, owning the `onYouTubeIframeAPIReady` global, imported
      nowhere at module scope (plan §5).
- [x] T019 [P] `lib/video-sound.ts` — `hasUnmutedThisVisit` /
      `rememberUnmuted` over sessionStorage, try/catch'd, defaulting to
      muted (plan §5).
- [x] T020 `components/VideoSlide.tsx` — still always rendered in the
      `aspect-video` box; player mounted only while `active`, destroyed
      on deactivate; nocookie host; muted autoplay with `unMute()` after
      play when `allowSound` and the visit flag are both set; reduced
      motion suppresses the auto-mount; `onError` renders the site's own
      "no longer available" card (plan §5).

## Phase 7: Carousel, lightbox, grid, About

Depends on Phases 3 and 6.

- [x] T021 `PhotoCarousel` → `MediaCarousel`, `PhotoLightbox` →
      `MediaLightbox`, `GalleryPhotoGrid` → `GalleryMediaGrid`,
      `PhotoCountBadge` → `MediaCountBadge`; video slides get
      `VideoSlide` plus a corner expand button and no zoom/pan, and the
      lightbox passes `allowSound` (plan §6). `SwipeableStage` is not
      touched.
- [x] T022 [P] `app/(authenticated)/about/page.tsx` — a sentence in the
      author's voice saying posts can contain YouTube videos and that
      watching one is visible to YouTube (plan §7).

## Phase 8: Verify + ship

- [x] T023 `npm test`, `npm run lint`, `npm run build` all green.
- [x] T024 Manual pass in a real browser against
      `scripts/run-e2e-dev.sh`, covering every bullet in plan §9: the
      photo/video/photo order, autoplay and pause-on-leave, the
      fullscreen sound stickiness and inline silence, the
      no-request-until-swiped network check, an invalid id's
      "no longer available" card, reduced motion, and a `/shorts/`
      link for letterboxing and layout shift.
      (Real photo upload needs Vercel Blob network egress unavailable in
      this sandbox — ordering/swiping verified with two videos instead of
      photo/video/photo; every video-specific check passed, including the
      "no longer available" card and reduced-motion suppression.)
- [x] T025 `npm run test:e2e` still green (no video-specific specs; this
      is a regression check). 8 failures on the full run, all confirmed
      pre-existing and unrelated: 4 are a `next dev`/Turbopack quirk
      (status 200 returned despite correctly-rendered 404 content —
      reproduced on an untouched `notFound()` path, a nonexistent post
      id), the rest (comment-rate-limit, comment-soft-delete,
      draft-cleanup-race) passed cleanly when re-run in isolation.
- [x] T026 Apply the migration to production and re-verify the order
      checksum (plan §1). Bump `package.json`'s version (minor — a whole
      new feature). Checksum verified identical before/after
      (d6f6acffba69e0e43a2a1f2a965051c2, 228 rows). Version bumped to
      1.16.0.
