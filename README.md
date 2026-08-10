# Japan Trip Blog

A travel blog documenting a year working in Japan through the JET Programme — photos and stories for friends and family.

## Status

Currently in the spec-driven design phase — no application code yet. Every feature gets a spec (goals, scenarios, functional requirements) worked out collaboratively before any planning or code.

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

Next.js (planned — implementation not yet started).

## Local development

Once app code exists: `next dev`, point `.env.local` at the real (remote) Neon
and Blob credentials, and edit away — Fast Refresh updates the browser
immediately on save. No proxy or local backend needed; Server
Components/Actions run in the dev server itself and call Neon/Blob directly.
