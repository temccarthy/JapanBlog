# Tasks: Japan Trip Blog — v1 (MVP)

Derived from [plan.md](plan.md) and [spec.md](spec.md). Tasks are ordered so
each phase's prerequisites are complete before it starts. `[P]` marks tasks
that touch disjoint files and can be done in any order relative to other `[P]`
tasks in the same phase — everything else is sequential as listed.

## Phase 1: Setup

- [x] T001 Init Next.js project (App Router, TypeScript, Tailwind)
- [x] T002 Install dependencies: `drizzle-orm`, `@neondatabase/serverless`,
      `drizzle-kit`, `iron-session`, `bcryptjs`, `@vercel/blob`, a Markdown
      pipeline (`remark`/`react-markdown`), `rehype-sanitize`, `vitest`,
      `@playwright/test`
- [x] T003 Create Neon project and Vercel Blob store; record pooled and
      direct `DATABASE_URL`s and `BLOB_READ_WRITE_TOKEN`
- [x] T004 `.env.example` documenting `READER_PASSWORD_HASH`,
      `AUTHOR_PASSWORD_HASH`, `SESSION_SECRET`, `DATABASE_URL`,
      `BLOB_READ_WRITE_TOKEN` (plan §3 secrets table) — no `NEXT_PUBLIC_`
      prefixes
- [x] T005 `drizzle.config.ts` — migrations run locally against the **direct**
      Neon connection string, never checked into a Vercel env var
- [x] T006 **Dashboard check (blocking, do before building §2/§3 further):**
      confirm Neon/Blob free-tier figures and whether Vercel Firewall
      rate-limiting is available on the Hobby plan (plan §2 note) — this
      decides whether T009/T014/T015 (fallback rate limiter) are needed at
      all. **Confirmed 2026-08-10: Firewall rate-limiting is available on
      Hobby — fallback rate limiter (T009, T014, T015) is skipped; a Firewall
      rule on `/login` is used instead.**

## Phase 2: Foundational — DB schema

- [x] T007 `lib/db/schema.ts` — `Post` table: `id` (uuid), `title`, `body`
      (raw markdown text), `publishedAt` (nullable timestamp), `createdAt`,
      `updatedAt`
- [x] T008 `lib/db/schema.ts` — `Photo` table: `id`, `postId` (FK → Post,
      `ON DELETE CASCADE`), `blobUrl`, `position` (integer)
- [ ] ~~T009 `lib/db/schema.ts` — `login_attempts` table (IP, timestamp), only
      needed if T006 finds Firewall unavailable on Hobby~~ Skipped — T006
      confirmed Firewall is available on Hobby.
- [x] T010 Generate and run the initial migration (`drizzle-kit`, direct
      connection string)
- [x] T011 `lib/db/index.ts` — Drizzle client via `drizzle-orm/neon-http`
      against the **pooled** connection string, for runtime use

## Phase 3: Foundational — Auth & password gate

Everything reader- or author-facing depends on this phase.

- [x] T012 `scripts/hash-password.ts` (one-off local tool, not shipped) —
      generate bcrypt hashes at cost factor 11 for the reader and author
      passwords
- [x] T013 `lib/session.ts` — iron-session config: cookie payload
      `{ role: 'reader' | 'author' }`, `httpOnly: true`, `secure` in
      production, `sameSite: 'lax'`, `cookieOptions.maxAge: undefined`,
      `ttl: 30 days`
- [ ] ~~T014 [P] `lib/rate-limit.ts` — pure lockout-check function against
      `login_attempts` (generous threshold, e.g. 10/15min; prunes old rows on
      write) — only if T006 requires the fallback~~ Skipped — Firewall
      available.
- [ ] ~~T015 [P] `tests/unit/rate-limit.test.ts` — unit test the lockout
      cadence math (plan §8)~~ Skipped — Firewall available.
- [x] T016 `lib/actions/auth.ts` `login` Server Action (Node runtime) —
      compares submitted password against **both** hashes unconditionally;
      issues session cookie on match. **Deviation from plan:** implemented
      as a Server Action, not `app/login/route.ts` — this Next.js version
      hard-errors if `route.ts` and `page.tsx` coexist at the same segment.
      Server Action gets Next's built-in Origin check for free and needs no
      middleware matcher changes, since `/login` is already unguarded.
- [x] T017 `app/login/page.tsx` + `LoginForm.tsx` — password form, `noindex`
      meta tag, no contact info rendered here
- [x] T018 `proxy.ts` — decrypts session cookie (Edge-compatible), enforces
      role (`/admin/*` → author), redirects to `/login?next=<path>`;
      open-redirect guard (`lib/safe-redirect.ts`, shared with the login
      action) via `new URL(next, origin)` origin comparison (rejects
      `https://evil.com`, `//evil.com`, `/\evil.com`, and rejects `next ===
      '/login'`); matcher excludes `/_next/static`, `/_next/image`,
      favicon, `/robots.txt`, `/api/photos/upload`. **Deviation from
      plan:** file is `proxy.ts`, not `middleware.ts` — Next.js 16
      deprecated and renamed the convention; `middleware.ts` still works
      but warns and will eventually be removed.
- [x] T019 `logout` Server Action (`lib/actions/auth.ts`) — clears session
      cookie

## Phase 4: Foundational — Sanitization

- [x] T020 [P] `lib/sanitize.ts` — `SanitizedMarkdown` component, Markdown →
      HTML at render time via `rehype-sanitize`'s default allowlist.
      **Addition beyond T002's dependency list:** also installed and wired
      `rehype-raw`. Verified empirically that without it, react-markdown
      already escapes embedded HTML as text before rehype-sanitize ever
      sees it — making the sanitizer a no-op against literal `<script>` in
      Markdown source, which contradicts plan §5's stated threat model.
      `rehype-raw` parses that HTML into the tree first so rehype-sanitize
      has something real to allowlist against.
- [x] T021 [P] `tests/unit/sanitize.test.ts` — verify `<script>` and
      event-handler attributes are stripped, normal Markdown output
      survives. Added `vitest.config.ts` + `npm test` script (didn't exist
      yet) to make this runnable — all 4 cases pass.

## Phase 5: Author posting (Post CRUD)

Depends on Phases 2–4.

- [x] T022 Server Action `createPost` (`lib/actions/posts.ts`) — title
      required, validated server-side (non-empty), creates row with
      `publishedAt: null`
- [x] T023 `app/admin/new/page.tsx` + `NewPostForm.tsx` — title-only form,
      submits to `createPost`, redirects to the new post's edit page
- [x] T024 `app/admin/posts/[id]/edit/page.tsx` — edit title/body form
      (photo UI added in Phase 6); independently re-verifies author role via
      `lib/require-author.ts` (defense in depth, not just middleware)
- [x] T025 Server Action `updatePost` — edits title/body
- [x] T026 Server Action `publishPost` — sets `publishedAt`
- [x] T027 Server Action `deletePost` — deletes the Post row (DB cascade
      removes Photo rows) and issues `del()` against each photo's Blob URL
      in the same action. Verified DB-layer insert/update/publish/cascade-
      delete directly against Neon; full UI flow (create → edit → publish →
      delete) confirmed working by the user in a real browser.
- [x] T028 `app/admin/page.tsx` — lists **all** posts (published +
      unpublished) with edit/delete/publish entry points

## Phase 6: Photo upload pipeline

Depends on Phase 5 (needs a `postId` to attach photos to).

- [x] T029 [P] `lib/re-encode-photo.ts` — canvas downscale to ~2000px long
      edge, convert to JPEG, strips EXIF (orientation applied as a pixel
      rotation first via `imageOrientation: "from-image"`, so downscaled
      photos aren't sideways). **Addition:** Chrome/Firefox can't decode
      HEIC via `createImageBitmap` at all (only Safari has OS-level HEIC
      support) — added `heic-to` (actively maintained WASM libheif decoder;
      the more commonly-referenced `heic2any` hasn't been touched since
      2023) to decode HEIC to a bitmap first, then it feeds the same
      downscale/encode path.
- [x] T030 `app/api/photos/upload/route.ts` — `handleUpload`
      `onBeforeGenerateToken`: verify author session before minting token,
      set `allowedContentTypes: ['image/jpeg','image/webp']`,
      `maximumSizeInBytes`, `addRandomSuffix: true`; `onUploadCompleted` is a
      no-op 200 (excluded from middleware matcher via T018 — verified via
      curl, and that an unauthenticated well-formed token request is
      correctly rejected)
- [x] T031 Server Action `insertPhoto` (`lib/actions/photos.ts`) — validates
      `blobUrl` hostname ends with `.blob.vercel-storage.com` (same suffix
      @vercel/blob's own SDK validates internally), inserts Photo row with
      `position`
- [x] T032 Photo upload UI (`PhotoManager.tsx`) — client SDK `upload()` call
      per photo, individual per-photo status/retry, partial failure never
      blocks publish. Confirmed working (JPEG and HEIC, after the heic-to
      addition) by the user.
- [x] T033 Reorder UI — up/down buttons per photo; Server Action rewrites
      the full `position` set for that post's photos. Confirmed working.
      State is owned client-side (plain `useState`, not synced via
      `router.refresh()`/`revalidatePath`) with rollback on a failed
      mutation — avoids fighting Next's own post-Server-Action view
      reconciliation with a second, redundant source of truth.
- [x] T034 Per-photo delete — Server Action calls `del()` on that photo's
      Blob URL before removing its row. Confirmed working.
- [x] T035 `next.config` — `images.remotePatterns` set to
      `*.public.blob.vercel-storage.com`; renders via `next/image` with
      explicit `sizes`. **Deviation:** rendered `unoptimized` — photos are
      already downscaled/compressed client-side (T029) so Next's Image
      Optimizer is redundant rework, and its new (Next 16) SSRF guard on
      resolved IPs false-positived on a NAT64 address in local dev
      (`dangerouslyAllowLocalIP` is documented as "only for private
      networks," which isn't this).

## Phase 7: Reader-facing routes

Depends on Phases 2–6 (needs published posts with photos to show).

- [x] T036 `app/(authenticated)/page.tsx` (timeline) — query `publishedAt IS
      NOT NULL`, order `publishedAt DESC`, one representative (first-
      position) photo per post, batched in one query (not N+1). **Bug
      caught by the build output:** with no dynamic API used, Next
      statically prerendered this page at build time — new posts wouldn't
      show without a redeploy. Fixed with `export const dynamic =
      "force-dynamic"`.
- [x] T037 `app/(authenticated)/posts/[id]/page.tsx` — reader sees
      published post or 404; author sees the same route as a preview if
      unpublished (independently re-verifies role via `getSession()`, not
      just proxy.ts)
- [x] T038 Copy-link button (`CopyLinkButton.tsx`) on the post page
- [x] T039 [P] `app/(authenticated)/about/page.tsx` — static About content
      as a Markdown string rendered through the same `SanitizedMarkdown`
      component as posts, not a DB row. Real content filled in by the user.
- [x] T040 `app/(authenticated)/layout.tsx` — footer/header shown only
      within a new `(authenticated)` route group (moved the timeline,
      posts, admin routes into it; `/login` stays outside, so it renders
      via the root layout with no header/footer/contact info at all — not
      just visually hidden). Footer renders real contact info and the form
      that posts to `logout`; header adds Timeline/About/Admin nav so About
      is actually reachable.

## Phase 8: Privacy posture & styling

- [x] T041 [P] `public/robots.txt` — disallow all crawling. Verified served
      (200, not redirected — excluded from both the auth matcher and
      middleware entirely).
- [x] T042 [P] `noindex` meta tag applied across all pages (esp. `/login`).
      Set once in `app/(authenticated)/layout.tsx` — Metadata merges down
      the tree, so it covers every page in that route group without
      repeating it per-page; `/login` already had its own from T017.
      Verified present in the rendered HTML.
- [x] T043 [P] Responsive layout pass — Tailwind default breakpoints applied
      to timeline, post page, admin pages, About page. Fixed flex-row
      layouts that could overflow on narrow screens (admin list rows,
      timeline list items, the footer) by stacking them below `sm:`, and
      added `w-full` to form inputs/textarea across Login/NewPost/EditPost
      forms that had no explicit width (browser default input sizing).

## Phase 9: E2E testing (password gate)

Depends on Phases 2–7 being functionally complete.

- [x] T044 Playwright setup + seeded test database. **Chose a throwaway Neon
      branch over local Postgres:** `lib/db/index.ts` uses
      `@neondatabase/serverless`'s HTTP driver, which doesn't speak plain
      Postgres wire protocol — a local Postgres would need Neon's own
      Go-based `wsproxy` (or a second driver path added into production
      code just for tests). A branch matches production exactly with zero
      code changes. Neon branches copy the parent's data too, not just
      schema — `tests/e2e/global-setup.ts` truncates it before each run.
      `E2E_DATABASE_URL` lives only in the gitignored `.env.local` (public
      repo); test password hashes/session secret are hardcoded fixtures in
      `tests/e2e/fixtures.ts` — not real secrets, safe to commit. The test
      server runs under `NODE_ENV=test` so Next's env loader skips
      `.env.local` and only the fixture values apply.
- [x] T045 E2E: unauthenticated request to `/`, `/posts/[id]`, `/admin*`
      redirects to `/login`
- [x] T046 E2E: wrong password is rejected
- [x] T047 E2E: reader password grants reader access, `/admin*` still
      blocked
- [x] T048 E2E: author password grants full access
- [x] T049 E2E: shared post link → login → redirected back to that exact
      path
- [x] T050 E2E: `/login?next=<payload>` does not redirect off-site for
      `https://evil.com`, `//evil.com`, `/\evil.com`
- [x] T051 E2E: unpublished post 404s for a reader session and is absent
      from `/`; renders as a preview for an author session

All 10 tests pass (`npm run test:e2e`).

## Phase 10: Launch polish

- [x] T052 Firewall confirmed available (T006) — verify the `/login`
      rate-limit rule manually via the Vercel dashboard
- [x] T053 Manual pass per plan §8 (no automated coverage needed): timeline
      rendering, photo upload/ordering UI end-to-end, About page content
- [x] T054 Time a full author flow (write post, upload photos, publish)
      against the success criterion of well under 15 minutes
