# Plan: Japan Trip Blog — v1 (MVP)

Technical plan for [spec.md](spec.md). See [constitution.md](../constitution.md) for
the cross-cutting principles this plan is answerable to.

## 1. Stack & Hosting

- **Framework:** Next.js, App Router.
- **Hosting:** Vercel. Native fit for Next.js, generous free tier for low-traffic
  personal use, and — the deciding factor — hosting, DB, and photo storage all
  live under one dashboard/login. Directly serves constitution principle 4
  (sustainable for solo maintenance while traveling): fewer accounts to manage.

## 2. Database & Photo Storage

- **Database:** Neon (Postgres), via Vercel's marketplace integration. Free tier
  (0.5 GB storage, 100 compute-hours/month) is ample for post/photo metadata.
  Compute auto-suspends after 5 min idle — adds a cold-start on the next
  request, not data loss; normal for serverless Postgres at this traffic level.
- **Query layer: Drizzle ORM**, using `drizzle-orm/neon-http` with
  `@neondatabase/serverless` against Neon's **pooled** connection string at
  runtime (serverless functions opening raw TCP `pg` connections against the
  direct string is a connection-exhaustion risk). `drizzle-kit` migrations run
  **locally** against the **direct** connection string, which is therefore
  local-only tooling and not a Vercel env var.
- **Photo storage:** Vercel Blob. Free tier (5 GB storage, 100 GB transfer/month)
  is generous for a travel blog's photo volume, and integrates natively with
  Vercel — no separate API keys or account.
  - **Note:** confirm these free-tier figures, and whether Vercel Firewall
    rate-limiting is available on the Hobby plan (§3), in the Vercel dashboard
    right before implementation starts — both are load-bearing for principle 2
    (low cost) and pricing/plan gating has shifted before.
- **Rejected:** Supabase (bundles DB+storage in one account) — its free-tier
  projects fully pause after 7 days of inactivity and require manual
  un-pausing, a bad fit for a maintainer who travels and may not touch the site
  for stretches.

### Photo upload pipeline

Vercel serverless functions cap request bodies at ~4.5 MB — a modern phone
photo routinely exceeds that, so uploads cannot go through a normal route
handler. Instead:

- **Client-side re-encode, before upload:** the browser re-encodes each photo
  via canvas — downscales to ~2000px on the long edge, converts HEIC (and
  anything else) to JPEG/WebP, and in doing so **strips EXIF metadata**. This
  one step fixes three separate problems in one function: HEIC won't render
  in most browsers, phone-photo EXIF carries GPS coordinates the author
  doesn't want attached to a link that gets shared onward, and downscaling
  protects the 5 GB storage quota. `allowedContentTypes` on the upload token
  (below) is therefore just `image/jpeg` and `image/webp` — HEIC is never
  actually uploaded.
- **Client-side upload** using Vercel Blob's `upload()` client SDK, which
  uploads the re-encoded file directly from the browser to Blob storage, with
  `addRandomSuffix: true` (never trust a client-supplied pathname).
- A server-side **token endpoint** (`onBeforeGenerateToken` in `handleUpload`,
  e.g. at `/api/photos/upload`) is the sole enforcement point: verifies the
  caller has an **author** session before minting a token, and sets
  `allowedContentTypes` and `maximumSizeInBytes`. This plan does not rely on
  Blob's `onUploadCompleted` webhook for anything — it's a no-op returning
  200. That callback still fires on every completed upload regardless
  (Blob's behavior, not this plan's choice), server-to-server with no session
  cookie and no browser `Origin` header — so `/api/photos/upload` is added to
  the middleware matcher's exclusions (§3) alongside the static-asset
  exclusions, or the callback gets 307'd to `/login` and every production
  upload fails (invisible locally, since the callback doesn't fire at all
  without a tunnel in dev). This is not an auth hole: `onBeforeGenerateToken`
  already gated the token mint, and `handleUpload` verifies the callback's
  request signature. Instead, the actual DB write happens client-side:
- **Photo-row insert is a Server Action**, called by the client after
  `upload()` resolves with the Blob URL. This keeps the write on the
  authenticated, Origin-checked path (§3) and keeps local dev simple. The
  action validates that the supplied `blobUrl` hostname matches the expected
  Blob store domain before writing it, since the value arrives as client
  input.
- **Orphan-upload handling:** the Post row is created by the "New Post" form
  submission (a title-collecting Server Action — see §4) with
  `publishedAt = null`, before any photos are uploaded. Photos then upload
  and attach to that `postId` as they complete. The explicit "Publish" action
  is what sets `publishedAt`. This isn't airtight — a tab close or network
  drop between the blob upload finishing and the Photo-row insert running
  leaves a blob with no row and no automatic way to find it. Mitigated, not
  eliminated: blob pathnames are prefixed with `postId`, so an occasional
  manual `list()` sweep can attribute and clean up strays. Acceptable
  residual risk at this volume; not worth a reconciliation job for a solo
  hobby blog.
- **Upload error handling:** each photo tracks its own upload status in the
  UI. A failed photo can be retried individually without re-uploading the
  others, and a partial failure never blocks publishing the post with
  whichever photos succeeded.
- **Delete cascade:** deleting a Post deletes its Photo rows (`ON DELETE
  CASCADE` at the DB level) and issues `del()` against each photo's Blob URL
  in the same server action. Without the Blob deletion, storage leaks against
  the free-tier quota with no way to find the orphans later. **Per-photo
  delete** on the edit page (removing one photo without deleting the whole
  post) issues the same `del()` call against that photo's Blob URL before
  removing its row — the cascade isn't the only path a Photo row disappears
  on.
- **Image delivery:** rendered via `next/image` with explicit `sizes`, so
  mobile readers get appropriately-scaled images rather than full-resolution
  uploads. `next.config` needs `images.remotePatterns` set to the Blob
  hostname. Check the Vercel Hobby plan's image-transformation quota
  separately from the Blob transfer quota — they're billed differently.
- **Gate coverage, noted explicitly:** Blob URLs are unguessable but not
  authenticated — middleware never sees a direct request to a Blob URL. This
  means photo files themselves sit outside the password gate even though
  every page that links to them is behind it. Treated as an accepted
  trade-off (matches how most password-gated sites handle asset hosting), not
  an oversight.

## 3. Auth

- Single `/login` page, used by both readers and the author (per spec's single
  landing page requirement).
- Reader password and author password stored as **bcrypt hashes in environment
  variables** — never plaintext at rest. Use `bcryptjs` (pure JS) rather than
  native `bcrypt`, to avoid a native build dependency. Both hashes use the **same cost factor** (11 —
  `bcryptjs` is pure JS and meaningfully slower than native bcrypt per round,
  and 11 holds the same practical security margin as 12 for a human-
  distributed shared secret at less serverless CPU per attempt) — mismatched
  cost factors would reintroduce a timing signal that the both-hash
  comparison below exists to remove. Uses async `bcrypt.compare`, never
  `compareSync`, so the request isn't blocked on it.
- **Runtime split, required by the Edge runtime:** Next.js middleware runs on
  Edge, where `bcryptjs`-style password hashing and DB drivers don't run.
  - Password **verification** happens only in the `/login` route handler
    (Node runtime).
  - **Middleware** does nothing but decrypt the iron-session cookie (Edge-
    compatible with iron-session v8+) and read `role` off it — no hashing, no
    DB access.
  - To avoid leaking which password matched via response-time differences,
    the `/login` handler compares the submitted password against **both**
    hashes unconditionally before deciding the result.
- On successful match, issue an **encrypted, signed session cookie** via
  `iron-session`, containing only `{ role: 'reader' | 'author' }`. No sessions
  table — avoids a DB round-trip per request and one less thing to maintain.
  Cookie flags, stated explicitly rather than left to defaults: `httpOnly:
  true`, `secure: true` in production, `sameSite: 'lax'`.
- Cookie is configured with `cookieOptions.maxAge: undefined` — iron-session's
  default `ttl` (14 days) otherwise seals an expiry into both the token and
  `maxAge`, which would silently contradict a "gone when the browser closes"
  intent. With `maxAge` unset it behaves as a true session cookie. A `ttl` of
  30 days is set anyway as a hard backstop behind that soft bound — mobile
  browsers routinely keep background tabs alive far longer than "closed"
  implies, so the browser-session behavior alone isn't a reliable expiry.
- **Middleware guards every route except `/login`**, and enforces role, not
  just presence of a cookie: any route → valid session required; `/admin/*` →
  `role === 'author'` specifically. No valid cookie → redirect to
  `/login?next=<original-path>`; after login, redirect back to that path.
  The middleware `matcher` excludes `/_next/static`, `/_next/image`, the
  favicon, `/robots.txt` (so crawlers can actually reach the disallow in §7
  instead of being redirected to `/login`), and `/api/photos/upload` (so
  Blob's unauthenticated `onUploadCompleted` server-to-server callback in §2
  isn't rejected).
  - **Open-redirect guard:** `next` is validated by resolving it against the
    request's own origin and comparing origins — `const target = new
    URL(next, request.nextUrl.origin); if (target.origin !==
    request.nextUrl.origin) next = '/'`. This (not a regex on the string)
    is what correctly rejects both `https://evil.com` and
    `//evil.com` — a browser-normalized protocol-relative variant that a
    naive `^/(?!/)` regex would miss, since URL parsing, not string
    prefix-matching, is what browsers actually do. Also reject `next ===
    '/login'` to prevent a redirect loop.
- **Defense in depth:** middleware is not the only check. Given real-world
  middleware-bypass CVEs (e.g. CVE-2025-29927), every component making a
  role-dependent decision — every `/admin` server component, every mutating
  server action, and `/posts/[id]`'s published-vs-preview branch (§4) —
  independently re-verifies the session and role. Middleware is the fast
  path, not the only path.
- **Rate limiting:** the entire privacy model rests on one shared, human-
  distributed password per role, so `/login` needs brute-force protection.
  First choice is a Vercel Firewall rate-limit rule on `/login` — but rule
  availability varies by plan, so this must be confirmed on the Hobby tier
  before relying on it (see §2 note). **Fallback, free at any plan tier:** a
  `login_attempts` table (IP address, timestamp), checked in the `/login`
  handler. Specifics that matter: (a) the lockout check runs **before** the
  two bcrypt comparisons, not after — otherwise every attacker request still
  costs two cost-11 bcrypt rounds of serverless compute, which is itself a
  low-cost-principle problem, not just a latency one; (b) IP is read from the
  first entry of the `x-forwarded-for` header (`NextRequest.ip` no longer
  exists as of Next 15); (c) old rows are pruned on write so a flood can't
  grow the table unbounded; (d) the threshold is generous (e.g. 10 failures /
  15 min, not 3) since IP-based lockout can otherwise catch legitimate
  readers behind carrier-grade NAT. This is genuinely non-trivial cadence
  logic (similar in kind to the constitution's own digest-batching example),
  so its lockout math gets a unit test regardless of which mechanism ships
  (see §8).
- **CSRF:** mutating admin actions (create/edit/delete/publish, photo-row
  insert) are implemented as Server Actions, which carry Next.js's built-in
  origin checks. Any route handler that mutates state additionally verifies
  the `Origin` header.
- **Logout:** a `logout` Server Action clears the session cookie, invoked by a
  form in the footer near the contact info (§6) — not a navigable route of
  its own, just an action the footer posts to. Needed so the author can drop
  access after logging in on a borrowed or shared device.
- Shape is extensible: a future real accounts system adds a `userId` claim to
  the same cookie rather than replacing the mechanism, per the spec's forward-
  compatibility note.

### Secrets & environment variables

| Variable | Purpose |
|---|---|
| `READER_PASSWORD_HASH` | bcrypt hash of the reader password |
| `AUTHOR_PASSWORD_HASH` | bcrypt hash of the author password |
| `SESSION_SECRET` | iron-session encryption key, 32+ chars |
| `DATABASE_URL` | Neon **pooled** connection string (runtime) |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob access |

(Neon's direct connection string, used by `drizzle-kit` migrations, is kept
locally and is not a Vercel env var — see §2.)

None are prefixed `NEXT_PUBLIC_` — all server-only. **Password rotation
procedure:** hash the new password locally, update the corresponding env var
in the Vercel dashboard, **also rotate `SESSION_SECRET` at the same time**
(this invalidates every existing session, which is the actual point — a
rotated password should mean nobody's old session survives it), then
**redeploy** — env var changes don't take effect without one. Worth
remembering before rotating a password while traveling.

## 4. Data Model

**Post**
- `id` — UUID, not a sequential integer. It appears in every shareable
  `/posts/[id]` URL; a sequential id would let anyone with one link
  enumerate roughly how many posts exist and guess at others, even though
  they'd still hit the password gate.
- `title` (required) — collected by the "New Post" form itself. Row creation
  is the **form submission** (a Server Action, a POST-triggered side effect),
  never a GET to `/admin/new` — link prefetching or a stray page refresh must
  not create rows. Non-empty is validated **server-side** in the Server
  Action, not just as client-side form validation.
- `body` — **raw Markdown**, stored as-is. Sanitization happens at render
  time only (see §5) — storing sanitized HTML instead would leave nothing
  valid to reload into the edit form.
- `publishedAt` (nullable timestamp) — set by the explicit "Publish" action,
  not at row creation (see photo upload pipeline in §2, which relies on the
  Post row existing pre-publish). Query discipline this implies, applied
  everywhere: every reader-facing read filters `publishedAt IS NOT NULL`, the
  timeline orders by `publishedAt DESC`, and `/posts/[id]` 404s for readers
  if the post's `publishedAt` is null (author sees a preview instead, via the
  same route — see §6).
- `createdAt`, `updatedAt`

**Photo**
- `id`
- `postId` (FK → Post, `ON DELETE CASCADE`)
- `blobUrl` (Vercel Blob URL)
- `position` (integer) — named `position` rather than `order`, which is a
  reserved SQL keyword. Reordering UI is **up/down buttons** per photo, not
  drag-and-drop — meaningfully less code and more reliable on a touchscreen.
  A move rewrites the full `position` set for that post's photos; per-post
  photo counts are small enough that fractional indexing is unnecessary
  complexity.

## 5. Input Sanitization

Author writes Markdown; it is stored raw (§4). On every render, it's
converted to HTML server-side and passed through an **allowlist HTML
sanitizer** (`rehype-sanitize`) — sanitization is a render-time step, never a
storage-time step. Belt-and-suspenders even though only the author writes it:
the author password is a shared secret, and unsanitized rendered HTML shown
to every reader is a stored-XSS surface if that secret ever leaks.

## 6. Routing

| Route | Access | Purpose |
|---|---|---|
| `/login` | public | password gate, both roles |
| `/` | reader+ | timeline, published posts newest first, one representative (first-position) photo per post |
| `/posts/[id]` | reader+ if published; author-only preview if not | individual post, the shareable URL |
| `/about` | reader+ | static About page content |
| `/admin` | author only | list of **all** posts (published and unpublished), with edit/delete/publish entry points |
| `/admin/new` | author only | title-only form; submitting it creates the Post row and redirects to its edit page |
| `/admin/posts/[id]/edit` | author only | edit title/body, upload/reorder/delete photos, publish, delete post |

`/admin` exists so an in-progress, never-published post (and its already-
uploaded Blob storage) is always reachable and cleanable — this is the
management surface the "delete posts" and "other site maintenance"
requirements need. Worth naming plainly: this incidentally covers
004-drafting's save/view/edit/delete-draft mechanics, forced by the upload
pipeline needing a Post row before publish (§2) — not scope creep, just a
side effect of this design. What's actually left for 004 is draft-specific
*UX* on top of this mechanism: an explicit "Save draft" affordance from
within the editor, autosave, and a resume flow — that spec should be
re-scoped against what v1 already provides when it comes up.

Contact info is not a separate page — it renders in a persistent layout
element (footer/header) shown only within the **authenticated** route group,
so it's visible on every page a signed-in reader or author sees, per the
spec's "displayed somewhere visible" requirement. `/login` — the one
publicly reachable page — carries no contact details, keeping them out of
view of unauthenticated scrapers. The footer also holds the form that posts
to the `logout` Server Action (§3).

`/posts/[id]` includes a **copy-link button** — satisfies the spec's success
criterion ("a reader can get a link to a post to share in 1 click").

## 7. Styling & Privacy Posture

- Responsive layout (constitution principle 1) via standard responsive CSS
  (e.g. Tailwind's default breakpoints) — no separate mobile app or view.
- **No third-party analytics, no tracking cookies, no tracking pixels in
  v1.** Stated explicitly now rather than rediscovered as an omission when
  003-subscriptions introduces reader email addresses — there's no
  reader-submitted data in v1 to protect beyond the shared passwords
  themselves, so principle 3 (reader privacy) is satisfied by having nothing
  to leak.
- `robots.txt` disallows all crawling (excluded from the middleware matcher,
  §3, so crawlers can actually reach it instead of being redirected to
  `/login`), and pages carry a `noindex` meta tag — this matters most on
  `/login` itself, since it's the only page a crawler can reach without a
  session; everything else is already unreachable to an unauthenticated
  crawler regardless. The password gate handles access, but the spec's
  intent ("away from bots and strangers") also means the domain shouldn't
  surface in search results.
- About page content lives as a Markdown file (or component) in the repo,
  edited directly and deployed via a normal commit — not a DB row. Matches
  spec's characterization of it as static, directly-edited content.

## 8. Testing

Per constitution principle 5 (targeted testing, not full coverage):

- **Unit (Vitest):**
  - the sanitization function — verify `<script>`, event-handler attributes,
    and other disallowed HTML are stripped while normal Markdown output
    survives.
  - the login-attempt lockout cadence math (§3 fallback rate limiter, if it
    ships) — non-trivial logic in the same category the constitution already
    flags (its own digest-batching example).
- **E2E (Playwright), password gate only.** Runs against a seeded database
  (local Postgres or a throwaway Neon branch) with known-value password
  hashes so results are deterministic:
  1. Unauthenticated request to `/`, `/posts/[id]`, or `/admin*` redirects to
     `/login`
  2. Wrong password is rejected
  3. Reader password → reader access granted, `/admin*` still blocked
     (role check, not just cookie presence)
  4. Author password → full access granted
  5. Shared post link → login → redirected back to that exact path
  6. `/login?next=<payload>` does **not** redirect off-site after login, for
     `https://evil.com`, `//evil.com`, and `/\evil.com`
  7. An unpublished post 404s for a reader session and is absent from `/`;
     the same URL renders as a preview for an author session

If the fallback rate limiter (§3) ships, its request-blocking behavior at the
HTTP layer is verified manually; only its cadence math is unit-tested. If
Vercel Firewall rate limiting is used instead, it's out of scope for the test
suite entirely — verified manually via the Firewall dashboard.

Everything else (timeline rendering, photo upload/ordering UI, About page
content) is verified manually.

## 9. Open Questions

- None currently — all decisions above were made collaboratively and
  confirmed, including the resolutions to all three review rounds' findings.
