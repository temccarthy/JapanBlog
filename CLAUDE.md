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
- **Auth is checked twice, deliberately.** `proxy.ts` (middleware) gates every
  route, but every role-dependent Server Component/Action *also* calls
  `requireAuthor()`/`getSession()` itself. This is intentional defense-in-depth
  against middleware-bypass CVEs (see the comments in `lib/require-author.ts`)
  — don't "simplify" it down to just the middleware check.
- **Posts have short, human-friendly IDs** (`lib/db/schema.ts`'s
  `generatePostId`), not UUIDs — they end up in links texted to family, so
  they're 8 chars from an alphabet with ambiguous characters (`0/O/1/I/l`)
  removed.
- **Photos live in Vercel Blob, not the DB** — `photos.blobUrl` just points at
  it. Uploading requires a real `postId` to exist first (storage path + a
  DB foreign key both need it), which is why creating a new post
  (`createDraftPost`) inserts an empty-titled row immediately and redirects
  into the edit screen, rather than collecting a title on a separate first
  screen. An abandoned empty draft cleans itself up client-side on leaving
  the page (`components/DraftCleanupWatcher.tsx` + `deleteIfEmptyDraft`,
  with a grace-period recheck to avoid racing an in-flight upload/save).
- **Design tokens are final ("Indigo harbour").** `app/globals.css`'s
  `--color-brand` etc. are the chosen palette, not placeholders. DESIGN.md
  (a compact map; full text in `.impeccable/design-full.md`) records the
  design system and why each choice was made: extend it, don't swap tokens.
- **This is spec-driven.** See "Specs" below before adding a feature.

## Structure

```
app/
  (authenticated)/        route group behind the password gate
    page.tsx              home timeline (lead post, then posts by month; sort + search)
    about/                 bio page
    admin/                 author-only: post list, edit/new (unified), photos
    posts/[id]/             single post + photo carousel/lightbox
    layout.tsx             shared nav/footer for every gated page
  login/                    public (no session)
  subscriptions/            confirm/ and manage/: also public, opened from emailed
                            links; the token in the URL is the credential
  api/
    photos/upload/          Vercel Blob client-upload handshake
    drafts/[id]/cleanup/    empty-draft cleanup (hit via sendBeacon/fetch,
                            not a Server Action — sendBeacon needs a URL)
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
tests/e2e/                  Playwright suite, own throwaway Neon branch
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
npm run db:migrate    # apply drizzle/ migrations to the REAL database (scripts/migrate.mts,
                       # reads DATABASE_URL_UNPOOLED from .env.local — the human runs this)
npm run db:migrate:e2e # same, against the throwaway E2E branch (reads .env.e2e only)
npm run test:e2e       # playwright test — needs E2E_DATABASE_URL in .env.e2e
                       # (a throwaway Neon branch, separate from DATABASE_URL)
```

Playwright's `webServer` boots its own `next dev` on port 3100 with
throwaway fixture credentials (`tests/e2e/fixtures.ts`) and `NODE_ENV=test`,
which makes Next skip `.env.local` entirely — real secrets never touch the
test run.

**Next 16 locks one dev server per project directory, keyed off `distDir`
(`<distDir>/dev/lock`), regardless of port.** By default that's a shared
lock (everything uses plain `.next`), so a second `next dev` in the same
checkout refuses to start. `next.config.ts` reads `NEXT_DIST_DIR` to
override `distDir`, and both `scripts/run-e2e-dev.sh` and Playwright's
`webServer` (`.next-e2e` / `.next-e2e-test` respectively) set it — so either
can run at the same time as a plain `npm run dev`, no need to stop one
before starting the other.

### Starting the servers (agents may)

An agent may start any of these itself, without asking:

- `npm run dev` (port 3000): the real database, photos and email. Fine for
  looking at pages; anything saved, deleted or sent there is real, so use the
  E2E server below to try out changes that write.
- `scripts/run-e2e-dev.sh` (port 3100): the throwaway E2E database.
- `npm run test:e2e`: starts its own server, also on port 3100. Stop
  `run-e2e-dev.sh` first or it can't start. It wipes the E2E database.

Check whether the human already has `npm run dev` running before starting
another, and stop only servers you started.

### Browser/manual testing (agent-driven)

`scripts/run-e2e-dev.sh` starts `next dev` on port 3100 against the
throwaway E2E Neon branch, using the same fixture passwords as the E2E
suite (`tests/e2e/fixtures.ts`: reader `e2e-test-reader-password`, author
`e2e-test-author-password`) — this is the correct way for an agent to
click through a feature in a real browser (e.g. via a headless-Chromium
driver) to verify it works. It reads its DB connection string from
`.env.e2e`, a file scoped to holding only `E2E_DATABASE_URL` — nothing
else lives there, so running it doesn't break the
standing rule against reading `.env*` files, which still covers `.env.local`
and everything else. It's safe to leave running alongside the human's own
`npm run dev` (see the distDir note above) — start it whenever a feature
needs a real-browser check, no need to ask the human to stop what they're
doing first.

## Deployment

Vercel project `japan-blog`, Git-connected:

- `main` → production, `www.timgoestojapan.com` (apex redirects to www).
- `beta.timgoestojapan.com` is **parked**: since the redesign merged to main
  (2026-12-16), it and `www.beta.` are 308 Vercel domain redirects to
  `www.timgoestojapan.com`. To bring beta back for unmerged work, edit the
  `beta.` domain in Vercel (Settings → Domains) to connect to the `beta` Git
  branch instead of redirecting, point `www.beta.` back at `beta.`, then push
  the work there, e.g. `git push origin <branch>:beta`. DNS is at
  Namecheap (`beta` and `www.beta` CNAMEs to Vercel), not Vercel; redirects
  are done in Vercel, not Namecheap, so HTTPS keeps working.
- The rest of this section describes beta while it's live.

**Beta shares production's database, Blob store and Resend.** Everything
done on beta is real: posts, comments, deletes, subscriber emails. Two
consequences:

- **Schema first.** Before pushing a branch with a new migration to `beta`,
  the migration must already be applied to prod (`npm run db:migrate`) and be
  backward-compatible with main's code, since both sites read one database.
- **Previews never get their own Neon branch.** Keep the Vercel–Neon
  integration's per-preview branching off. A database copy that shares the
  Blob store means deleting a photo on beta deletes the file prod still
  points at.

Behaviour that differs on beta (preview, `VERCEL_ENV !== "production"`):

- Cron jobs run only on production; prod's daily run covers both sites.
- Scheduling a post skips the QStash timer (`lib/schedule-timer.ts`). Prod's
  daily cron (12:00 UTC) publishes anything due and arms timers for the next
  6 days, so a post scheduled on beta for before that run publishes late.
- Email links use `VERCEL_PROJECT_PRODUCTION_URL`, so they point at the main
  site even when sent from beta.
- Session cookies are host-only: a beta login is separate from the main site.

## Key Principles

- **From `specs/constitution.md`** (cross-cutting, applies to every feature):
  responsive on mobile and desktop; low ongoing cost (free/cheap tiers only);
  reader privacy (submitted data never shared/sold/exposed); sustainable for
  solo maintenance while traveling (a guardrail against scope creep, not a
  nice-to-have); *targeted* testing — unit tests for non-trivial logic,
  e2e for security-critical paths, everything else verified manually.
- **Specs before code.** `specs/NNN-feature-name/` holds `spec.md` (goals,
  scenarios, requirements), `plan.md`, `tasks.md`. `specs/001-japan-blog-mvp`
  is the shipped v1. Most later specs (up to `024-architecture-deepening-2`)
  are built too, but not all (`006-posting-reminders` has no code): check
  whether app code for a feature actually exists before assuming a
  spec has landed. **The visual redesign has shipped.** Read
  `specs/redesign-handoff.md` before any UI work for the decisions made and
  the options rejected; its status and next-steps sections predate the merge.
- **UI system**: `components/Button.tsx` (variant/size props, no external
  variant library — `cva`/`clsx` aren't dependencies), `lib/cn.ts` for
  conditional classes (use it instead of a bare `.join(" ")`, which leaves
  stray spaces on an empty branch). Photo-heavy, mobile-first, built for a
  non-technical audience (family) — see git log on the UI-redesign work for
  the reasoning trail if extending it.
- **Keep the E2E database in sync with prod.** Whenever a migration is added
  (`drizzle-kit generate`, or `--custom` for hand-written SQL), apply it to
  BOTH databases in the same sitting: `npm run db:migrate` (human, real DB)
  and `npm run db:migrate:e2e` (agent may run). Before finishing any
  schema/migration task, verify the E2E branch's `drizzle.__drizzle_migrations`
  row count matches prod's — a stale E2E branch silently breaks tests and
  browser checks. Never change either schema by hand-run SQL without also
  recording it in the ledger; use migration files. Don't use
  `drizzle-kit migrate`: with only the Neon serverless driver installed it
  exits 1 with no error message (see `scripts/migrate.mts`).
- **Server Actions do real side effects** (DB writes, redirects) — never wire
  one to a GET-reachable page/Link when the effect must happen exactly once;
  trigger via an actual `<form>` submit instead (see `createDraftPost` and
  its comment for why).
