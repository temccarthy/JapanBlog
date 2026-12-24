# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Friends and family back home of Tim, who is spending at least a year in rural
Nagasaki as an Assistant Language Teacher on the JET Programme. Readers are an
even mix of older family (parents, grandparents, relatives; less comfortable
with technology) and friends around Tim's age. Mostly reading on phones,
often after getting a texted link to a single post.

Their job: keep up with where Tim has been, what Tim is doing and how Tim is
feeling, without needing social media accounts, and reach back out to Tim.

The second user is Tim (the author role), writing and managing posts,
often on the move while traveling.

## Product Purpose

One private place that keeps many people in the loop at once, replacing
one-at-a-time catch-ups by text and call. Success means readers actually come
back for new posts, can follow along easily, and feel connected enough to
reply or reach out.

## Positioning

Letters home, not a feed. A personal journal of a specific year in a specific
place: how life feels, not just what it looks like. The writing matters as
much as the photos. It's private, written for people who already know and
care about Tim, rather than an audience.

## Operating Context

- Readers get a shared reader password and links texted by Tim. Shared post
  links still lead through the password page.
- The timeline is newest first (featured post plus a grid), with sort, search
  and paging. Posts have photo/video carousels and a lightbox, locations and
  a map, and threaded comments.
- Readers can subscribe by email to new posts (immediately or weekly digest).
- Galleries are photo-focused collections alongside posts.
- Author tools: drafts, scheduling, edit-conflict handling, photo upload,
  comment notifications.

## Capabilities and Constraints

- Password-gated: two shared passwords (reader, author), no per-person
  accounts. Not public; not indexed.
- Low ongoing cost: free or cheap tiers only (Vercel, Neon, Vercel Blob).
  Fonts and assets must be free to use.
- Responsive on mobile and desktop for every page.
- Sustainable for solo maintenance while traveling: favor simple over clever.
- Reader privacy: reader emails and comment names never exposed beyond what
  the site needs.
- Short, human-friendly post IDs, because links get texted to family.
- Specs come before code (specs/, constitution in specs/constitution.md).

## Brand Commitments

- Site name: "Tim goes to Japan" (login page uses "Tim goes to Japan!").
- Voice: casual, warm, first person; it's Tim talking to people Tim knows.
- Logo mark: the simple line-drawn torii icon in the nav (TorriIcon in
  components/icons.tsx). Tim likes its simplicity; it may be replaced only
  by something better that keeps that simplicity. No other brand assets
  exist yet. Current colors are explicitly
  placeholders.

## Evidence on Hand

- Real content lives in the production database and Vercel Blob: Tim's
  posts, photos, videos, galleries and About page. Use real content, or the
  the scratch server's mock data (`npm run dev:scratch -- --mock`) for local checks; never invent posts,
  reader quotes or places Tim hasn't been.
- No testimonials, press or follower counts exist, and none should be made up.

## Product Principles

1. Writing first. Long personal posts should be a pleasure to read; photos
   support the story rather than bury it.
2. Easy for everyone. A grandparent on a phone should never get lost or
   stuck; well-known patterns beat clever ones.
3. Personal, not a product. It should feel like Tim's place, not a startup
   template or a social network.
4. Keep it simple to run. Nothing that needs ongoing upkeep, paid services
   or constant tending while traveling.
5. Private by design. Nothing about readers leaks, and nothing on the site
   presents itself as public.

## Accessibility & Inclusion

- Some readers may use larger text settings: layouts must hold up under
  browser/OS text scaling, and body text should stay comfortably large.
- No other specific needs known; follow WCAG AA as the baseline.
