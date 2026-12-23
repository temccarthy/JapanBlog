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

## Specs

- [001-japan-blog-mvp](specs/001-japan-blog-mvp/spec.md) — v1: posts, timeline, password gate, sharing, about page
- [002-replies](specs/002-replies/spec.md) — comments on posts
- [003-subscriptions](specs/003-subscriptions/spec.md) — email notifications and digests
- [004-drafting](specs/004-drafting/spec.md) — save/edit drafts before publishing
- [005-threading](specs/005-threading/spec.md) — threaded comment replies
- [006-posting-reminders](specs/006-posting-reminders/spec.md) — remind the author to post after a quiet stretch (not built)
- [007-timeline-browsing](specs/007-timeline-browsing/spec.md) — sort and search the timeline (its page numbers were replaced by 020)
- [008-post-locations](specs/008-post-locations/spec.md) — post locations and a map page
- [009-comment-notifications](specs/009-comment-notifications/spec.md) — author notification bell for new comments
- [010-galleries](specs/010-galleries/spec.md) — photo galleries
- [011-multiple-post-locations](specs/011-multiple-post-locations/spec.md) — more than one location per post
- [012-video-support](specs/012-video-support/spec.md) — YouTube videos in posts and galleries
- [013-scheduled-posts](specs/013-scheduled-posts/spec.md) — choose when a post or gallery publishes
- [014-pinned-galleries](specs/014-pinned-galleries/spec.md) — pin galleries, and pull photos from other galleries
- [015-edit-conflicts](specs/015-edit-conflicts/spec.md) — stop an old tab overwriting newer edits
- [016-external-images](specs/016-external-images/spec.md) — add a photo by linking to an image elsewhere
- [017-architecture-deepening](specs/017-architecture-deepening/spec.md) — four refactors that gather scattered rules
- [018-home-redesign](specs/018-home-redesign/spec.md) — lead post, month-grouped list, search in the top bar (load-as-you-scroll moved to 020)
- [019-post-page-redesign](specs/019-post-page-redesign/spec.md) — photo-first post page with quieter replies
- [020-load-as-you-scroll](specs/020-load-as-you-scroll/spec.md) — more posts and galleries load as you scroll; the list ends with a 終 seal
- [021-test-emails](specs/021-test-emails/spec.md) — send one subscriber a test email from the admin page
- [022-date-hover-time](specs/022-date-hover-time/spec.md) — see the full time by hovering over or tapping a date
- [023-stay-signed-in](specs/023-stay-signed-in/spec.md) — sign-ins last 30 days from the last visit
- [024-architecture-deepening-2](specs/024-architecture-deepening-2/spec.md) — five more refactors, each fixing bugs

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
npm run test:e2e       # playwright, against a throwaway Neon branch (.env.e2e)
npm run db:migrate     # apply drizzle/ migrations to the real database
npm run db:migrate:e2e # same, against the E2E branch
```

Point `.env.local` at the real Neon, Blob and Resend credentials and edit
away; Fast Refresh updates the browser on save. Anything saved, deleted or
emailed from there is real. Password hashes come from
`npx tsx scripts/hash-password.ts <password>`.

Every new migration goes to both databases in the same sitting, so the E2E
branch never drifts from prod.

`scripts/run-e2e-dev.sh` starts a second `next dev` on port 3100 against the
throwaway E2E branch with committed fixture passwords, reading only
`.env.e2e`. It runs alongside the normal dev server (it uses its own
`.next-e2e` build directory), but stop it before `npm run test:e2e`, which
uses the same port. `npx tsx scripts/seed-e2e-mock.ts` fills that
branch with realistic mock posts, galleries and comments for clicking
around; re-run it after `npm run test:e2e`, which wipes it.

See [CLAUDE.md](CLAUDE.md) for the fuller project guide.
