# Japan Trip Blog

A travel blog documenting a year working in Japan through the JET Programme — photos and stories for friends and family.

## Status

Spec-driven: every feature gets a spec (goals, scenarios, functional
requirements), a plan, and a task list worked out before code. Shipped so
far: [001-japan-blog-mvp](specs/001-japan-blog-mvp/spec.md) (v1 — posts,
timeline, password gate, sharing, about page),
[004-drafting](specs/004-drafting/spec.md) (drafts, via 001's own
publish/unpublish mechanism), and [002-replies](specs/002-replies/spec.md)
(flat comments on posts). Everything else below is proposed/future scope —
check the spec's own status before assuming it's live.

## Specs

- [001-japan-blog-mvp](specs/001-japan-blog-mvp/spec.md) — v1 scope: posts, timeline, password gate, sharing, about page
- [002-replies](specs/002-replies/spec.md) — flat comments on posts
- [003-subscriptions](specs/003-subscriptions/spec.md) — reader/author email notifications
- [004-drafting](specs/004-drafting/spec.md) — save/edit drafts before publishing
- [005-threading](specs/005-threading/spec.md) — threaded comment replies
- [006-posting-reminders](specs/006-posting-reminders/spec.md) — remind the author to post after a period of inactivity
- [007-timeline-browsing](specs/007-timeline-browsing/spec.md) — sort, search, and paginate the timeline
- [008-post-locations](specs/008-post-locations/spec.md) — attach locations to posts and view them on a map

## Tech stack

Next.js (App Router), Drizzle ORM + Neon (Postgres), Vercel Blob for photo
storage, iron-session for auth. See
[001-japan-blog-mvp/plan.md](specs/001-japan-blog-mvp/plan.md) for the full
rationale.

## Local development

```
npm run dev          # next dev — Server Components/Actions hit the real
                      # (remote) Neon/Blob directly, no local backend needed
npm run build         # next build
npm run lint          # eslint
npm test              # vitest run — unit tests
npm run test:e2e       # playwright test — needs E2E_DATABASE_URL in .env.e2e
```

Point `.env.local` at the real (remote) Neon and Blob credentials, and edit
away — Fast Refresh updates the browser immediately on save.

`scripts/run-e2e-dev.sh` starts a second `next dev` (port 3100) against a
throwaway E2E Neon branch and committed fixture passwords, reading only
`.env.e2e` — useful for clicking through a feature against disposable data
without touching real site content. It can run at the same time as the
normal dev server: it points at its own `.next-e2e` build directory (Next
otherwise refuses to run two dev servers from one project directory,
regardless of port). See [CLAUDE.md](CLAUDE.md) for the full detail.
