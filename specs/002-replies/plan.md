# Plan: Replies (Comments)

Technical plan for [spec.md](spec.md). See [constitution.md](../constitution.md)
for the cross-cutting principles this plan is answerable to, and
[001-japan-blog-mvp/plan.md](../001-japan-blog-mvp/plan.md) for the stack this
builds on (Next.js App Router, Drizzle/Neon, iron-session auth) — nothing here
introduces a new piece of infrastructure.

## 1. Data Model

**Comment**
- `id` — `uuid`, `defaultRandom()`. Unlike Post's human-friendly nanoid id,
  a comment never appears in a shareable URL on its own, so there's no
  readability requirement driving the choice — matches Photo's id instead.
- `postId` — FK → `posts.id`, `ON DELETE CASCADE` (matches Photo — a deleted
  post takes its comments with it, no orphan rows).
- `authorName` — `text`, not null. Validated server-side: trimmed, non-empty,
  capped at 80 characters.
- `body` — `text`, not null. Validated server-side: trimmed, non-empty,
  capped at 2000 characters, with stray control characters stripped (see §2).
- `createdAt` — `timestamp` with timezone, not null, `defaultNow()`.

No `updatedAt` — per spec, comments are immutable after posting (FR: "not
allow the reader to edit comments after posting"), so there's nothing to
track a second timestamp for. No reader-account reference in this increment
(see spec's Non-Goals), but nothing here blocks adding one later — an
optional nullable `readerId` column could be added without touching existing
rows, which is the forward-compatibility the spec's Non-Goals section asks
for.

Comments are read newest-post-first the same way everything else is, but
**oldest-first within a post** (`createdAt ASC`) — a comment thread reads
top-to-bottom as a conversation, the same convention as every other blog
commenting system.

## 2. Input Handling & Sanitization

Comments are **plain text, not Markdown** — the spec's scenarios describe a
name + a reply, not a formatting need, and skipping a Markdown pipeline here
avoids pulling `SanitizedMarkdown`'s HTML-allowlist machinery into a surface
that doesn't need it. Concretely:

- Stored value is trimmed plain text — no HTML, no Markdown syntax
  interpreted.
- A shared `sanitizeCommentInput()` helper (`lib/sanitize-comment.ts` — kept
  out of `lib/comments.ts` so this pure function can be unit-tested without
  pulling in `lib/db`, which throws at import time without `DATABASE_URL`
  set) trims
  leading/trailing whitespace, strips non-printable control characters
  (keeping newline/tab), collapses 3+ consecutive blank lines to a single
  blank line, and enforces the 80/2000-character caps from §1 — applied to
  both `authorName` and `body` (with each field's own cap). Empty-after-trim
  is rejected with a form error, same pattern as `saveOrPublishPost`'s title
  check in `lib/actions/posts.ts`.
- Rendering is a plain React text node (`<p className="whitespace-pre-wrap">
  {comment.body}</p>`) — **never** `dangerouslySetInnerHTML`. React escapes
  string children by default, which is what actually neutralizes
  `<script>`-style input; `sanitizeCommentInput()` is a content-quality and
  abuse-resistance pass (length caps, control-character stripping) on top of
  that, not the thing standing between a reader and stored XSS. Worth being
  explicit about this split, since 001's plan leans on an HTML allowlist for
  the *same-sounding* requirement on post bodies — the two are different
  problems solved differently, and the difference is why this doesn't need a
  Markdown/HTML pipeline at all.
- This non-trivial validation logic gets unit test coverage per the
  constitution's testing principle (§5 below) — same category as
  `sanitize.test.ts`.

## 3. Server Actions (`lib/actions/comments.ts`)

- **`createComment(postId, prevState, formData)`** — any authenticated
  session (reader or author; comments aren't author-only). Independently
  re-verifies a session exists via `getSession()` (defense in depth, per
  001's pattern — though here every route under `(authenticated)` is already
  gated by `proxy.ts`, so this is the same belt-and-suspenders check every
  other Server Action makes, not a stronger one). Validates the target post
  exists and is **published** — commenting on a draft/preview isn't a
  scenario the spec describes, and a reader can't reach an unpublished
  post's page to find the form anyway (see `posts/[id]/page.tsx`'s existing
  404 branch); the author previewing an unpublished post simply doesn't see
  a comment form, rather than the action silently accepting a comment no
  reader could ever have produced. Runs `sanitizeCommentInput()` on both
  fields (§2), inserts the row, `revalidatePath(`/posts/${postId}`)`.
- **`deleteComment(commentId, postId)`** — `requireAuthor()`. `postId` is
  passed alongside `commentId` (rather than looked up) purely so the action
  knows which path to revalidate without an extra read, the same shape as
  `deletePost` already taking what it needs directly. Deletes the row,
  `revalidatePath(`/posts/${postId}`)`.

No rate limiting or spam defense beyond the existing password gate — per
constitution principle 4 (sustainable for solo maintenance) and consistent
with how 001 already treats the shared reader password as the access
control: anyone who can reach the comment form already has a valid session,
same trust boundary as everything else behind it. Worth naming as a
deliberate non-decision rather than an oversight, in case it needs
revisiting if the reader password ever leaks more broadly than intended.

## 4. UI

- `lib/comments.ts` — `getPostComments(postId)`, alongside the existing
  `getPostPhotos`/`getPostOrNotFound` in `lib/posts.ts` (kept as a separate
  file rather than added to `posts.ts`, since comments are their own concern
  with their own validation module living next to it).
- New component `components/Comments.tsx` — a comment list plus a form,
  rendered as a client component (needs `useActionState` for the form, the
  same pattern `saveOrPublishPost` already uses). Takes the post's comments
  and `postId` as props from the server-rendered page, so the list itself
  doesn't need its own client-side fetch.
  - Each comment renders author name, timestamp (same `toLocaleString`
    formatting `posts/[id]/page.tsx` already uses for `publishedAt`), and
    body text (`whitespace-pre-wrap`, plain text per §2).
  - A delete control appears per-comment only when `isAuthor` — same prop
    threading `PostContent.tsx` already does for its own Edit-link check —
    bound to `deleteComment`, with a `window.confirm` guard matching
    `DeletePostButton.tsx`'s pattern (delete is destructive and
    irreversible, same category).
  - The form (name + body fields, submit button) renders only when the post
    is published — mirrors §3's server-side rule, so an author previewing a
    draft doesn't see an unusable form; `FormError` renders validation
    errors from `useActionState`, matching the edit-post form's error
    handling.
- Wired into `app/(authenticated)/posts/[id]/page.tsx`, passed through
  `PostContent.tsx` the same way `photos` and `isAuthor` already are —
  `<Comments postId={post.id} comments={postComments} isAuthor={...} />`
  placed after the post body, inside the same `max-w-2xl` content column.

## 5. Testing

Per constitution principle 5 (targeted testing, not full coverage):

- **Unit (Vitest):** `tests/unit/comments.test.ts` — `sanitizeCommentInput()`
  (§2): trims whitespace, strips control characters, collapses excess blank
  lines, enforces the 80/2000-char caps, rejects empty-after-trim input.
- **Manual:** posting a comment as a reader, posting as the author, deleting
  a comment as the author, confirming a reader session has no delete
  control, confirming the comment form is absent from an unpublished
  preview, confirming a `<script>`-containing comment renders as inert text
  (verifies the React-escaping claim in §2 empirically, not just by
  inspection).

**Revised:** originally no E2E coverage was planned here — the reasoning was
that comment create/delete is a normal authenticated Server Action, not a
security-critical path like the password gate. That held until 005's
soft-delete branching and §5a's rate limiter shipped: both are Server
Actions that can't be unit-tested directly (they call `headers()`/
`cookies()`, which need a real Next.js request context a bare Vitest
process doesn't have), and both took real manual back-and-forth to verify
correctly during development — exactly the kind of regression a cheap,
repeatable test catches that a one-off manual check doesn't. Two specs
were added: `tests/e2e/comment-soft-delete.spec.ts` (soft-delete-with-
replies shows "[deleted]" and keeps replies visible; a childless comment
is still removed entirely) and `tests/e2e/comment-rate-limit.spec.ts`
(the threshold blocks with the expected error, everything under it
succeeds). Comment *creation* validation (sanitization, the published-post
gate) stays out of E2E — that's still adequately covered by the unit tests
above plus manual checks, per the original reasoning.

## 5a. Author Marking, Comment Counts, Rate Limiting

Three small additions on top of the shipped comments feature, added
together in one pass:

- **Author marking** — `comments.byAuthor` (boolean, not null, default
  `false`), stamped in `createComment` from `session.role === "author"`,
  never from the `authorName` form field (any reader could type "Tim").
  `components/Comments.tsx` renders a small "Author" badge next to the name
  when set and the comment isn't soft-deleted.
- **Comment counts** — `lib/comments.ts`'s `getCommentCountsByPost(postIds)`,
  one grouped `count(*)` query batched across every listed post (same
  not-N+1 shape as `lib/posts.ts`'s `getRepresentativePhotosByPost`).
  Surfaced on the **admin list only** (`app/(authenticated)/admin/page.tsx`,
  next to each row's Published/Draft line) — deliberately not added to the
  reader-facing timeline, since the value here is the author seeing
  engagement at a glance, not a reader-facing metric the spec ever asked
  for. A soft-deleted comment (005-threading) still counts — it's real
  content that existed, matching how the post page's own "Comments (N)"
  header already counts it.
- **Rate limiting** — a `comment_attempts` table (`ip`, `createdAt` only,
  no FK to posts — an attempt isn't post-scoped). `createComment` checks
  the requester's IP (`x-forwarded-for`'s first entry, same extraction
  001-japan-blog-mvp/plan.md §3 specified for its own unused login
  fallback limiter — `NextRequest.ip` doesn't exist as of Next 15) against
  attempts in the last 5 minutes; 8 or more blocks the request with a form
  error, checked **before** any other work (session check aside) so a
  flood doesn't pay for a DB read of the post plus sanitization. A
  successful pass through the check records a new attempt row regardless
  of what happens afterward (unpublished post, failed validation) — a
  script that always sends invalid input still has to count against the
  limiter — but a **blocked** request itself doesn't add a row, since the
  existing rows already justify blocking the next one too. Pruned (rows
  older than the window deleted) on every write, so the table can't grow
  unbounded — same discipline as the unused login limiter design. The
  window/threshold constants and the counting logic
  (`lib/comment-rate-limit.ts`'s `isRateLimited`) are pure and unit-tested,
  same category as the login lockout math 001's plan already calls out.
  Generous on purpose (8 per 5 minutes) — this is meant to stop a script,
  not rate-limit a real back-and-forth conversation, and an overly tight
  limit risks catching legitimate readers behind carrier-grade NAT sharing
  one IP.

## 6. Open Questions

- None — all decisions above (plain text over Markdown, oldest-first
  ordering, no rate limiting, comments gated on published-only) were made
  in this planning pass and are stated as decisions, not left open.
