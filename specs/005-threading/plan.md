# Plan: Threading

Technical plan for [spec.md](spec.md). See [constitution.md](../constitution.md)
for cross-cutting principles, and
[002-replies/plan.md](../002-replies/plan.md) for the flat-comments plan this
extends — schema, Server Actions, and UI here are all modifications to what
002 already shipped, not a new subsystem.

## 1. Data Model

Two new columns on the existing `comments` table (`lib/db/schema.ts`):

- `parentId` — `uuid`, nullable, `references(() => comments.id, { onDelete:
  "cascade" })`. Null means top-level (002's original shape, unchanged).
  Set means this is a reply, and **always points at a top-level comment**,
  never at another reply — the one-level-nesting decision from spec.md §6.
  `onDelete: "cascade"` is a DB-level safety net matching every other FK in
  this schema, not the actual enforcement mechanism: application code (§3)
  guarantees a comment with replies is never hard-deleted, so this cascade
  should in practice never fire from `deleteComment`. It still fires
  correctly when a whole **post** is deleted (existing `postId` cascade) —
  that path intentionally takes every comment, parents and replies alike.
- `deletedAt` — `timestamp` with timezone, nullable. Set instead of the row
  being removed when `deleteComment` is called on a comment that has
  replies (§3) — spec.md §5's "keep the replies visible, show the deleted
  parent as '[deleted]'" requirement. `authorName`/`body` are left as-is in
  the row (not overwritten or cleared) — simpler than a separate
  soft-delete-audit mechanism, and nothing in the spec asks for the
  original content to be recoverable by the author, so nothing renders it
  once `deletedAt` is set (§4). A comment with **no** replies still gets a
  real `DELETE`, exactly like 002's original behavior — `deletedAt` only
  ever gets used on the "had replies" branch, so there's no dangling
  "[deleted]" stub for a comment nobody ever replied to (spec.md §8).

No change to `authorName`/`body`/`createdAt` from 002's plan.

## 2. Reply-to-a-Reply Flattening

`createComment` (§3) resolves whatever `parentId` the client sends: if that
target comment's own `parentId` is non-null (i.e. the reader clicked "Reply"
on a reply, not a top-level comment), the new comment's `parentId` is set to
the **target's parent** instead of the target itself. This is what makes
one-level nesting hold as an invariant enforced at write time, not just a UI
convention — a hand-crafted request can't create a two-level chain. The
reader-facing effect matches common platforms (Twitter, YouTube): replying
to a reply lands your comment in the same flat reply list, not nested one
level deeper.

This resolution is non-trivial logic per the constitution's testing
principle, so it gets unit test coverage (§6) — same category as
`sanitizeCommentInput` already has.

## 3. Server Actions (`lib/actions/comments.ts`)

- **`createComment(postId, prevState, formData)`** — unchanged session/
  published-post checks from 002. New: reads `formData.get("parentId")`
  (empty/absent means top-level, same as today). If present, looks up that
  comment's own `parentId` and applies §2's flattening before the insert.
  Also verifies the resolved parent actually belongs to `postId` (defense
  against a hand-crafted `parentId` from a different post) and isn't itself
  soft-deleted-with-no-replies... — actually: a soft-deleted comment (its
  `deletedAt` is set) can still legitimately have new replies added to it
  after the fact (the thread stays alive even though its root is
  "[deleted]"), so **no** check against `deletedAt` here — only that the
  parent exists and matches `postId`.
- **`deleteComment(commentId, postId)`** — `requireAuthor()`, unchanged.
  New: before deleting, counts rows where `parentId = commentId`. Zero →
  `DELETE` the row (002's original behavior). One or more → `UPDATE ...
  SET deletedAt = now()` instead, row stays, replies stay attached and
  visible. Either branch ends the same way: `revalidatePath` on the post's
  page.

## 4. UI

- `lib/comments.ts` — `getPostComments(postId)` still returns the flat
  list (all columns, both top-level and replies, ordered `createdAt ASC`);
  grouping into "top-level + its replies" moves into a new pure helper,
  `lib/group-comments.ts`, `groupComments(flatComments)` →
  `{ id, ..., replies: Comment[] }[]`, kept out of `lib/comments.ts` for the
  same reason `sanitizeCommentInput` lives in its own file (unit-testable
  without importing `lib/db`, per 002-replies/plan.md §2).
- `components/Comments.tsx` — renders `groupComments(comments)`: each
  top-level comment, then its replies indented beneath it. A comment whose
  `deletedAt` is set renders "[deleted]" in place of name/body (both for
  top-level comments and, in principle, replies — though replies can never
  themselves be soft-deleted, since a reply can't have children to
  preserve; a reply's delete is always the hard-delete branch).
- **Reply control**: a "Reply" link/button under every visible comment
  (top-level or reply — §2's server-side flattening means it's always safe
  to show, even under a reply). Clicking it opens an inline reply form for
  that comment; only one reply form open at a time, tracked as
  `replyingToId: string | null` local state in `Comments.tsx`. No "Reply"
  control on a comment whose `deletedAt` is set (nothing there to reply
  "to" in the UI sense, even though the thread itself can still receive
  replies via the flattening rule — replying to a `[deleted]` slot's
  visible replies still works, since those are real, non-deleted rows).
- The existing single comment form and the new per-comment reply form
  share one extracted component, `components/CommentForm.tsx` (name/body
  inputs, `useActionState` + `createComment`, `FormError`), parameterized
  by an optional `parentId` and an `onPosted` callback (closes the reply
  box after a successful submit, by setting `replyingToId` back to `null`)
  — avoids duplicating the form markup and submit-state handling that
  002-replies/plan.md §4 already built for the top-level form.
- No delete-control change beyond what already exists — the same
  `isAuthor`-gated delete button 002 shipped works unmodified: the
  Server Action decides hard vs. soft delete (§3), the UI just re-renders
  whatever `getPostComments` returns next.
- **Collapse control**: a chevron toggle on every comment (top-level or
  reply), local UI state only (`collapsedIds: Set<string>` in
  `Comments.tsx` — no DB column, no Server Action; resets on reload, which
  is fine for a reading aid). Collapsing a top-level comment hides its body
  and its entire replies list, showing a `(N replies)` count instead;
  collapsing a reply just hides its own body, since a reply has no children
  to fold away (the one-level-nesting cap from §2 again keeping this simple
  — no recursive collapse-state bookkeeping needed).

## 5. Migration

One migration adding `parent_id` (nullable uuid, self-referencing FK,
`ON DELETE CASCADE`) and `deleted_at` (nullable timestamptz) to `comments`.
Backward compatible with every existing row (both new columns nullable,
default null) — no backfill needed.

## 6. Testing

Per constitution principle 5 (targeted testing, not full coverage):

- **Unit (Vitest):**
  - `groupComments()` (`lib/group-comments.ts`) — top-level comments keep
    their insertion order, each gets its replies attached in `createdAt`
    order, a comment with no replies gets an empty `replies` array.
  - The reply-to-a-reply flattening resolution (§2) — extracted as a pure
    function (e.g. `resolveParentId(target, allComments)`) so it's
    testable without a DB: replying to a top-level comment keeps that
    `parentId`; replying to a reply resolves to the reply's own parent.
- **Manual:** reply as a reader and confirm nesting; delete a top-level
  comment that has replies and confirm "[deleted]" appears while replies
  stay visible; delete a top-level comment with no replies and confirm it
  disappears entirely; delete a reply and confirm it disappears entirely
  (never soft-deleted, since it can't have children); reply to a reply and
  confirm the new comment lands as a sibling, not a grandchild.

No E2E coverage, same rationale as 002-replies/plan.md §5 — this is a
normal authenticated Server Action path, not a security-critical one.

## 7. Open Questions

- None — one-level nesting, the flattening rule, and soft-vs-hard delete
  were all decided in this planning pass (spec.md §6–§8) rather than left
  open.
