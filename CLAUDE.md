@AGENTS.md

## Versioning

`package.json`'s `version` is the site version, shown on the About page. Bump it
with every commit: patch (1.1.x) for small fixes/tweaks, minor (1.x.0) for a
whole new feature. Don't bump for docs-only or non-shipping changes.

# Japan Trip Blog

> A password-gated travel blog (Next.js App Router) documenting a year on the
> JET Programme in rural Nagasaki — built for friends and family, not the
> public web.

## Start Here

- **Two roles, one password each.** `reader` and `author`, set via
  `READER_PASSWORD_HASH`/`AUTHOR_PASSWORD_HASH` (bcrypt), sessions via
  `iron-session` (`lib/session.ts`). No usernames — it's a shared-password
  gate, not per-person accounts.
- **Auth is checked twice, deliberately.** `proxy.ts` (middleware) gates
  everything except the public pages below and the cron, webhook and upload
  routes, which check their own credentials. Every role-dependent Server
  Component/Action *also* calls `requireAuthor()`/`getSession()` itself. This is intentional defense-in-depth
  against middleware-bypass CVEs (see the comments in `lib/require-author.ts`)
  — don't "simplify" it down to just the middleware check.
- **Posts have short, human-friendly IDs** (`lib/db/schema.ts`'s
  `generatePostId`), not UUIDs — they end up in links texted to family, so
  they're 8 chars from an alphabet with ambiguous characters (`0/O/1/I/l`)
  removed.
- **Photos live in Vercel Blob or at an outside link, not the DB.** A `photos`
  row holds either `blobUrl` (an upload) or `sourceUrl` (an image linked from
  elsewhere), never both. Photos and YouTube videos attach to posts through
  `post_media`, so several posts and galleries can share one: never delete a
  photo's file just because one post drops it (`lib/stored-media.ts` decides).
- **Galleries are posts.** A gallery is a `posts` row with a different `kind`;
  most code handles both.
- **New posts start as an empty row.** Attaching media needs a real post id,
  so `createDraftPost`/`createDraftGallery` insert an empty-titled row and
  redirect to the edit screen. An abandoned empty draft is deleted when the
  author leaves the page (`components/DraftCleanupWatcher.tsx` +
  `deleteIfEmptyDraft`), after waiting for uploads still running and a short
  grace period. A draft with unsaved writing kept on the device
  (`lib/draft-backup.ts`) is left alone so the writing can be restored.
- **Design tokens are final ("Indigo harbour").** `app/globals.css`'s
  `--color-brand` etc. are the chosen palette, not placeholders. DESIGN.md
  (a compact map; full text in `.impeccable/design-full.md`) records the
  design system and why each choice was made: extend it, don't swap tokens.
- **This is spec-driven.** See "Specs before code" below before adding a feature.
- **Never push to main without asking.** A push to main automatically redeploys the 
  site, so always prompt before `git push`.


## Structure

```
app/
  (authenticated)/        route group behind the password gate
    page.tsx              home timeline (lead post, then posts by month; sort + search)
    about/                 bio page
    admin/                 author-only: post and gallery list, editor, subscribers
    posts/[id]/             single post + media carousel/lightbox
    galleries/              gallery list + single gallery
    map/                    every location on one map
    subscriptions/          subscribe to email updates
    layout.tsx             shared nav/footer for every gated page
  login/                    public (no session)
  subscriptions/            confirm/ and manage/: also public, opened from emailed
                            links; the token in the URL is the credential
  api/
    photos/upload/          Vercel Blob client-upload handshake
    drafts/[id]/cleanup/    empty-draft cleanup (hit via sendBeacon/fetch,
                            not a Server Action — sendBeacon needs a URL)
    external-image/, video-still/   outside images and YouTube stills, served
                            through this site
    geocode/                place names for the location picker
    cron/digests/           the one daily job: overdue scheduled posts, digests,
                            unused-photo cleanup
    cron/publish-scheduled/ called by QStash when a scheduled post is due
    webhooks/resend/        drops subscribers whose address permanently bounces
  globals.css               design tokens + base typography
components/                 shared UI: Button, icons.tsx, SiteNav (hamburger
                             on mobile), MediaCarousel/MediaLightbox, FormError,
                             MediaCountBadge, DeletePostButton, NewPostButton
lib/
  db/                       Drizzle schema (schema.ts) + client (index.ts)
  actions/                  Server Actions, one file per area: content.ts, media.ts, …
  session.ts, require-author.ts, safe-redirect.ts   auth/security helpers
  sanitize.tsx              Markdown -> sanitized HTML for post bodies
  content-emails.ts         what the new-post, digest and reply emails say
                            (pure); send-content-emails.ts picks
                            who gets each and sends them
  subscribers.ts            every subscriber rule and write; subscription-input.ts
                            parses the forms (pure)
  attempt-limit.ts          per-IP-address limits, numbers in attempt-policies.ts
  stored-media.ts           a stored photo/video from upload to deletion, files
                            included; orphan-blobs.ts decides what's unused (pure)
  media-attachments.ts      attach/move/remove on a post, with body link remap
  edit-session.ts, location-list.ts, media-session.ts
                            the editor's state: saving, places, uploads and
                            media order (no React, no DB; unit tested)
  content-lifecycle.ts      save, publish, schedule, delete
  useUnsavedChangesGuard.ts, cn.ts, placeholderGradient.ts
specs/                      spec-driven design docs (see below)
tests/unit/                 Vitest suite
tests/db/                   Vitest against a real local Postgres: what deletes,
                            emails or guards access
tests/e2e/                  Playwright suite, on a throwaway local Postgres
tests/phone/                one reader's visit, against the production build
scripts/test-db/            the local Postgres and Neon adapter the tests use
drizzle/                    generated SQL migrations
proxy.ts                    Next middleware — the first (not only) auth gate
```

## Commands

```
npm run dev          # next dev — Server Components/Actions hit the real
                      # (remote) Neon/Blob directly, no local backend needed
npm run build         # next build
npm run lint          # eslint
npm test              # vitest run — unit tests (sanitization, redirect safety, etc.)
npm run test:db       # database tests (digests, photo cleanup, daily job, webhook)
npm run test:phone    # the finished build, on a phone-sized screen
npm run test:all      # unit, database, browser, then phone; stops at the first failure
npm run db:migrate    # apply drizzle/ migrations to the REAL database (scripts/migrate.mts,
                       # reads DATABASE_URL_UNPOOLED from .env.local — the human runs this)
npm run db:migrate:e2e # same, against Neon's e2e branch (reads .env.e2e only)
npm run test:e2e       # playwright, against a throwaway local Postgres
npm run test:e2e -- edit-conflicts     # one file, or -g "name"
npm run test:e2e:neon                  # the Neon check: Neon's e2e branch
npm run dev:scratch    # agents' scratch server on port 3100
```

The phone test builds from a copy of the working tree with no `.env*` file in
it (`next build` and `next start` would load `.env.local`'s real keys), and
serves it on port 3104. The copy has no font cache, so this test needs a
network connection every time.

**When to run what:** while working, only the related tests. Before asking to
push, `npm run test:all`. Run the Neon check as well after a migration, a Neon
or Drizzle upgrade, or a change to `lib/db/index.ts`.

The database, browser and phone tests and the scratch server start their own Postgres 17
(`brew install postgresql@17`) and delete it afterwards. The site keeps its
normal Neon driver: `scripts/test-db/` answers it locally and refuses any
request to Neon. `scripts/e2e.mts` runs the tests in three groups at once,
each with its own server (ports 3101-3103), database, `.next-e2e-test-<group>`
build folder and saved sign-ins. Their `next dev` runs with `NODE_ENV=test`,
which makes Next skip `.env.local` entirely — real secrets never touch a test
run. The first run after an install needs a network connection, because Next
downloads the site's fonts once.

A test must not act on a page before it has hydrated: the local database
answers faster than a busy dev server sends JavaScript. Sign in with
`loginAs`/`enterPassword`, wait for `editorReady` on an editor page not
opened by `signInAs`, and wait for the screen to change (not just the
database) before typing over it.

**Next 16 locks one dev server per project directory, keyed off `distDir`
(`<distDir>/dev/lock`), regardless of port.** By default that's a shared
lock (everything uses plain `.next`), so a second `next dev` in the same
checkout refuses to start. `next.config.ts` reads `NEXT_DIST_DIR` to
override `distDir`, and both `scripts/dev-scratch.mts` and Playwright's
`webServer` (`.next-e2e` / `.next-e2e-test-<group>`) set it — so either
can run at the same time as a plain `npm run dev`, no need to stop one
before starting the other.

### Starting the servers (agents may)

An agent may start any of these itself, without asking:

- `npm run dev` (port 3000): the real database, photos and email. Fine for
  looking at pages; anything saved, deleted or sent there is real, so use the
  scratch server below to try out changes that write.
- `npm run dev:scratch` (port 3100): a throwaway, empty local database. For
  agents only: the human looks at new features on port 3000.
- `npm run test:e2e`: starts its own servers on ports 3101-3103, so it can
  run while the other two are up.

Check whether the human already has `npm run dev` running before starting
another, and stop only servers you started.

### Browser/manual testing (agent-driven)

`npm run dev:scratch` starts `next dev` on port 3100 against a throwaway local
database, using the same fixture passwords as the E2E suite
(`tests/e2e/fixtures.ts`: reader `e2e-test-reader-password`, author
`e2e-test-author-password`) — this is the correct way for an agent to
click through a feature in a real browser (e.g. via a headless-Chromium
driver) to verify it works. It starts empty; `npm run dev:scratch -- --mock`
loads the mock posts (`--mock --many` for enough to scroll). It reads no
`.env*` file, and the database is deleted when it stops. Start it whenever a
feature needs a real-browser check, no need to ask the human to stop what
they're doing first.

## Deployment

Vercel project `japan-blog`, Git-connected:

- `main` → production, `www.timgoestojapan.com` (apex redirects to www).
- There is no staging site. The human checks new features on port 3000 before
  deploying; agents try out changes that write on port 3100.
- DNS is at Namecheap; domain redirects are set in Vercel.
- **Migrate before pushing.** A push to `main` deploys straight away, so apply
  any new migration to prod first (the human runs `npm run db:migrate`), and keep it
  compatible with the code already live.
- **Previews never get their own Neon branch.** Vercel can build a preview for
  any other pushed branch. Keep the Vercel–Neon integration's per-preview
  branching off: a database copy that shares the Blob store means deleting a
  photo on a preview deletes the file prod still points at.
- **Scheduled posts** publish through a QStash timer that is only set in
  production (`lib/schedule-timer.ts`). The daily cron (12:00 UTC) publishes
  anything overdue and sets timers for the next 6 days.

## Key Principles

- **From `specs/constitution.md`** (cross-cutting, applies to every feature):
  responsive on mobile and desktop; low ongoing cost (free/cheap tiers only);
  reader privacy (submitted data never shared/sold/exposed); sustainable for
  solo maintenance while traveling (a guardrail against scope creep, not a
  nice-to-have); *targeted* testing — unit tests for non-trivial logic,
  database tests for code that deletes, emails or guards access, e2e for
  security-critical paths, everything else verified manually.
- **Specs before code.** `specs/NNN-feature-name/` holds `spec.md` (goals,
  scenarios, requirements), `plan.md`, `tasks.md`. `specs/001-japan-blog-mvp`
  is the shipped v1. Most later specs (up to `026-offline-editing`)
  are built too, but not all (`006-posting-reminders` has no code): check
  whether app code for a feature actually exists before assuming a
  spec has landed. **The visual redesign has shipped.** Read
  `specs/redesign-handoff.md` before any UI work for the decisions made and
  the options rejected; its status and next-steps sections predate the merge.
- **UI system**: `components/Button.tsx` (variant/size props, no external
  variant library — `cva`/`clsx` aren't dependencies), `lib/cn.ts` for
  conditional classes (use it instead of a bare `.join(" ")`, which leaves
  stray spaces on an empty branch). Photo-heavy, mobile-first, built for a
  non-technical audience (family) — see DESIGN.md for the
  reasoning if extending it.
- **Migrations.** Add one with `drizzle-kit generate`, or `--custom` for
  hand-written SQL. Local test databases apply every migration by themselves.
  The human applies it to prod (`npm run db:migrate`) before pushing. The Neon
  check (`npm run test:e2e:neon`) applies it to Neon's e2e branch first, so run
  it after any migration. Never change a real schema by hand-run SQL without
  also recording it in the ledger; use migration files. Don't use
  `drizzle-kit migrate`: with only the Neon serverless driver installed it
  exits 1 with no error message (see `scripts/migrate.mts`).
- **Server Actions do real side effects** (DB writes, redirects) — never wire
  one to a GET-reachable page/Link when the effect must happen exactly once;
  trigger via an actual `<form>` submit instead (see `createDraftPost` and
  its comment for why).
