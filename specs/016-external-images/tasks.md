# Tasks: External Images

- [x] T001 Thinker red-team of the plan; folded in (connect-time address check, 4 MB buffered cap, header minimization, CHECK constraints, URL length cap, failure no-store)
- [x] T002 `lib/db/schema.ts` photos: nullable `blob_url`/`content_hash`, unique `source_url`, two CHECKs; `drizzle-kit generate`; `npm run db:migrate:e2e`
- [x] T003 `lib/media.ts` `external`/`sourceUrl` on photo items, `photoDisplayUrls`, `emailPhotoUrl`; `lib/posts.ts` read helpers + picker + uploads-only photo count
- [x] T004 `lib/external-image.ts` safe fetch (lookup-time address check, redirects, type + signature, size cap, deadline) + unit tests
- [x] T005 `attachExternalImage` action; orphan cleanup never `del()`s a source URL; emails link the source URL
- [x] T006 `/api/external-image/[photoId]` gated proxy route + e2e gate test
- [x] T007 `PostImage` placeholder fallback; link box accepts YouTube or image links; `ExternalImageBadge` in the editor grid and picker
- [x] T008 Browser check on the E2E dev server (add/refuse cases, dedup, badges, no outside-host requests from reader pages, dead-link placeholder after reload, orphan cleanup), lint, tsc, unit tests, full e2e suite, production build
- [x] T009 Bump version, commit
- [x] T010 Human runs `npm run db:migrate` for prod before deploying (done 2026-11-27); E2E branch has 19 migration rows
- [x] T011 Thinker build-gate review: GO; fixed its nits (dropped PostImage's redundant mount check, placeholder in the lightbox)
