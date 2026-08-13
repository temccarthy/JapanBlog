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
- **Design tokens are still placeholders.** `app/globals.css`'s `--color-brand`
  etc. are a workable blue/white starting palette, explicitly not final —
  expect them to change without much else needing to.
- **This is spec-driven.** See "Specs" below before adding a feature.

## Structure

```
app/
  (authenticated)/        route group behind the password gate
    page.tsx              home timeline (newest-first, featured post + grid)
    about/                 bio page
    admin/                 author-only: post list, edit/new (unified), photos
    posts/[id]/             single post + photo carousel/lightbox
    layout.tsx             shared nav/footer for every gated page
  login/                    the one publicly-reachable page
  api/
    photos/upload/          Vercel Blob client-upload handshake
    drafts/[id]/cleanup/    empty-draft cleanup (hit via sendBeacon/fetch,
                            not a Server Action — sendBeacon needs a URL)
  globals.css               design tokens + base typography
components/                 shared UI: Button, icons.tsx, SiteNav (hamburger
                             on mobile), PhotoCarousel/PhotoLightbox, FormError,
                             PhotoCountBadge, DeletePostButton, NewPostButton
lib/
  db/                       Drizzle schema (schema.ts) + client (index.ts)
  actions/                  Server Actions: posts.ts, photos.ts, auth.ts
  session.ts, require-author.ts, safe-redirect.ts   auth/security helpers
  sanitize.ts               Markdown -> sanitized HTML for post bodies
  useSwipeNav.ts, useUnsavedChangesGuard.ts, cn.ts, placeholderGradient.ts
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
npm run test:e2e       # playwright test — needs E2E_DATABASE_URL in .env.local
                       # (a throwaway Neon branch, separate from DATABASE_URL)
```

Playwright's `webServer` boots its own `next dev` on port 3100 with
throwaway fixture credentials (`tests/e2e/fixtures.ts`) and `NODE_ENV=test`,
which makes Next skip `.env.local` entirely — real secrets never touch the
test run. **Next 16 locks one dev server per project directory regardless of
port**, so `npm run test:e2e` can't run alongside an already-running
`npm run dev` in the same checkout; stop one before starting the other.

## Key Principles

- **From `specs/constitution.md`** (cross-cutting, applies to every feature):
  responsive on mobile and desktop; low ongoing cost (free/cheap tiers only);
  reader privacy (submitted data never shared/sold/exposed); sustainable for
  solo maintenance while traveling (a guardrail against scope creep, not a
  nice-to-have); *targeted* testing — unit tests for non-trivial logic,
  e2e for security-critical paths, everything else verified manually.
- **Specs before code.** `specs/NNN-feature-name/` holds `spec.md` (goals,
  scenarios, requirements), `plan.md`, `tasks.md`. `specs/001-japan-blog-mvp`
  is the shipped v1; later-numbered specs (`002-replies` through
  `008-post-locations`) are proposed/future scope, not necessarily built yet
  — check whether app code for a feature actually exists before assuming a
  spec has landed.
- **UI system**: `components/Button.tsx` (variant/size props, no external
  variant library — `cva`/`clsx` aren't dependencies), `lib/cn.ts` for
  conditional classes (use it instead of a bare `.join(" ")`, which leaves
  stray spaces on an empty branch). Photo-heavy, mobile-first, built for a
  non-technical audience (family) — see git log on the UI-redesign work for
  the reasoning trail if extending it.
- **Server Actions do real side effects** (DB writes, redirects) — never wire
  one to a GET-reachable page/Link when the effect must happen exactly once;
  trigger via an actual `<form>` submit instead (see `createDraftPost` and
  its comment for why).
