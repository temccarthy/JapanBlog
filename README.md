# Japan Trip Blog

A travel blog documenting a year working in Japan through the JET Programme — photos, videos and stories for friends and family. Password-gated, not for the public web.

## Features

- **Posts and timeline** — Markdown posts with photo/video carousels and a
  lightbox, on a timeline led by one post, then grouped by month. Sorting and
  keyword search; more posts load as you scroll.
- **Galleries** — photo-focused collections, a counterpart to posts. The
  author can pin favourites to the top.
- **Video and outside images** — YouTube videos, and images linked from
  elsewhere on the web, alongside photos in posts and galleries.
- **Locations and map** — one or more locations per post (labels auto-filled
  by reverse geocoding), plus a map page of everything.
- **Comments** — threaded, collapsible replies. The author gets a
  notification bell plus instant, daily or weekly comment emails.
- **Subscriptions** — readers subscribe by email (double opt-in) to new
  posts, immediately or as a weekly digest.
- **Drafts and scheduling** — save and edit before publishing, or pick a time
  to publish. Abandoned empty drafts clean themselves up, and a save from an
  out-of-date tab is refused rather than overwriting newer work.
- **Two passwords, two roles** — a shared reader password and an author
  password. No per-person accounts. A sign-in lasts 30 days from the last visit.

## Status

Spec-driven: every feature gets a spec (goals, scenarios, requirements), a
plan and a task list before code. Everything in `specs/` has shipped except
[006-posting-reminders](specs/006-posting-reminders/spec.md). Cross-cutting
principles live in [constitution.md](specs/constitution.md).

## Tech stack

- Next.js 16 (App Router), React 19, Tailwind 4
- Drizzle ORM + Neon (Postgres)
- Vercel Blob for photos, Vercel hosting + a daily cron for digests, overdue
  scheduled posts and unused-photo cleanup
- Upstash QStash to publish scheduled posts on time
- iron-session + bcrypt for the password gate
- Resend + React Email for all emails
- MapLibre with OpenFreeMap tiles; Nominatim for reverse geocoding

See [001-japan-blog-mvp/plan.md](specs/001-japan-blog-mvp/plan.md) for the
original rationale, and each later spec's `plan.md` for its additions.

## Local development

```
npm run dev            # next dev, port 3000, against the real (remote) Neon/Blob
npm run build          # next build
npm run lint           # eslint
npm test               # vitest unit tests
npm run test:db        # database tests
npm run test:e2e       # playwright browser tests
npm run test:phone     # the production build, at phone size
npm run test:all       # all of them, quickest first
npm run test:e2e:neon  # browser tests against Neon's e2e branch
npm run db:migrate     # apply drizzle/ migrations to the real database
npm run db:migrate:e2e # same, against the E2E branch
```

The database, browser and phone tests need Postgres 17 (`brew install postgresql@17`).
They start and delete their own database, so no settings file or network is
needed. The exceptions: the first run after an install, when Next downloads
the site's fonts, and the phone test, which downloads them every time. Run `npm run test:all` before pushing.

Point `.env.local` at the real Neon, Blob and Resend credentials and edit
away; Fast Refresh updates the browser on save. Anything saved, deleted or
emailed from there is real. Password hashes come from
`npx tsx scripts/hash-password.ts <password>`.

Local test databases apply migrations by themselves. Apply a new one to the
real database with `npm run db:migrate` before pushing, and run
`npm run test:e2e:neon` (which reads `.env.e2e`) after a migration, a Neon or
Drizzle upgrade, or a change to the database connection code.

See [CLAUDE.md](CLAUDE.md) for the fuller project guide.
