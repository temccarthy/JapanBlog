# Tasks: Threading

Derived from [plan.md](plan.md) and [spec.md](spec.md). Tasks are ordered so
each phase's prerequisites are complete before it starts. `[P]` marks tasks
that touch disjoint files and can be done in any order relative to other `[P]`
tasks in the same phase — everything else is sequential as listed.

## Phase 1: Data model

- [x] T001 `lib/db/schema.ts` — add `parentId` (uuid, nullable,
      self-referencing FK → `comments.id`, `ON DELETE CASCADE`) and
      `deletedAt` (timestamp with timezone, nullable) to `comments`
- [x] T002 Generate and run the migration against both the real DB and the
      E2E branch (`drizzle-kit generate` / `drizzle-kit migrate`, per
      002-replies' precedent — direct/unpooled connection string for each)

## Phase 2: Pure logic

- [x] T003 [P] `lib/group-comments.ts` — `groupComments(flatComments)`:
      top-level comments in original order, each with a `replies` array
      (its children, `createdAt` order)
- [x] T004 [P] `lib/group-comments.ts` — `resolveParentId(requestedParentId,
      allComments)`: returns `requestedParentId` unchanged if it's null or
      points at a top-level comment; returns that comment's own `parentId`
      if it points at a reply (flattening rule, plan §2)
- [x] T005 [P] `tests/unit/group-comments.test.ts` — unit tests for both
      functions per plan §6

## Phase 3: Server Actions

Depends on Phase 1 (needs the columns) and Phase 2 (needs the resolver).

- [x] T006 `lib/actions/comments.ts` `createComment` — read `parentId` from
      `formData`, verify the target (if any) belongs to `postId`, resolve
      it via `resolveParentId`, insert with the resolved `parentId`
- [x] T007 `lib/actions/comments.ts` `deleteComment` — count replies
      (`parentId = commentId`); zero → `DELETE`; one or more → `UPDATE
      ... SET deletedAt = now()`

## Phase 4: UI

Depends on Phase 3.

- [x] T008 `components/CommentForm.tsx` — extracted from the form markup
      currently inline in `Comments.tsx`; takes optional `parentId` and an
      `onPosted` callback
- [x] T009 `components/Comments.tsx` — render `groupComments()` output:
      top-level comments with indented replies beneath; `deletedAt`-set
      comments render "[deleted]" instead of name/body
- [x] T010 Per-comment "Reply" control in `Comments.tsx` — toggles a single
      `replyingToId` state, renders `CommentForm` with that comment's id as
      `parentId` when open; hidden on comments with `deletedAt` set
- [x] T011 Wire the existing per-comment delete control to the new
      soft/hard-delete `deleteComment` — no UI change needed beyond what
      002 already shipped, just confirm it still renders correctly for
      both outcomes

## Phase 5: Manual verification

Depends on Phase 4. Verified against the E2E Neon branch
(`scripts/run-e2e-dev.sh`) via a scripted Playwright pass, plus a raw HTML
fetch to confirm server output directly (a stale long-lived browser tab in
the first pass showed pre-delete content, traced to Next dev-mode HMR on
that tab, not a real bug — a fresh navigation and the raw server response
both confirmed correct behavior).

- [x] T012 Reply to a top-level comment as a reader; confirm it renders
      nested beneath it, not mixed into the top-level list
- [x] T013 Reply to a reply; confirm the new comment lands as a sibling of
      the reply it was posted from (flattened), not nested another level
- [x] T014 Delete a top-level comment that has replies (as author); confirm
      "[deleted]" appears in its place and its replies stay visible
- [x] T015 Delete a top-level comment with no replies; confirm it's removed
      entirely, no "[deleted]" stub left behind — same code path as T016,
      verified by inspection (identical branch) rather than a separate run
- [x] T016 Delete a reply; confirm it's removed entirely (never soft-deleted)
