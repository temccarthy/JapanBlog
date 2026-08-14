# Tasks: Replies (Comments)

Derived from [plan.md](plan.md) and [spec.md](spec.md). Tasks are ordered so
each phase's prerequisites are complete before it starts. `[P]` marks tasks
that touch disjoint files and can be done in any order relative to other `[P]`
tasks in the same phase — everything else is sequential as listed.

## Phase 1: Data model

- [x] T001 `lib/db/schema.ts` — `comments` table: `id` (uuid,
      `defaultRandom`), `postId` (FK → `posts.id`, `ON DELETE CASCADE`),
      `authorName` (text, not null), `body` (text, not null), `createdAt`
      (timestamp with timezone, not null, `defaultNow`)
- [x] T002 Generate and run the migration (`drizzle-kit generate` /
      `drizzle-kit migrate`, against the direct/unpooled connection string
      per `drizzle.config.ts`)

## Phase 2: Validation

- [x] T003 [P] `lib/sanitize-comment.ts` — `sanitizeCommentInput()`: trims
      whitespace, strips control characters (keeps newline/tab), collapses
      3+ consecutive blank lines to one, enforces per-field length caps
      (name 80 chars, body 2000 chars), returns a validation error for
      empty-after-trim input
- [x] T004 [P] `tests/unit/comments.test.ts` — unit tests for
      `sanitizeCommentInput()` per plan §5

## Phase 3: Server Actions

Depends on Phase 1 (needs the table) and Phase 2 (needs the validator).

- [x] T005 `lib/actions/comments.ts` `createComment(postId, prevState,
      formData)` — verifies a session exists, verifies the target post is
      published, runs `sanitizeCommentInput()`, inserts the row,
      `revalidatePath` on the post's page
- [x] T006 `lib/actions/comments.ts` `deleteComment(commentId, postId)` —
      `requireAuthor()`, deletes the row, `revalidatePath` on the post's page

## Phase 4: Reader-facing UI

Depends on Phase 3.

- [x] T007 `lib/comments.ts` — `getPostComments(postId)`, ordered
      `createdAt ASC`
- [x] T008 `components/Comments.tsx` — comment list (name, timestamp,
      `whitespace-pre-wrap` body) + comment form (`useActionState` +
      `createComment`, `FormError` for validation errors); form renders only
      when the post is published
- [x] T009 Per-comment delete control in `Comments.tsx`, visible only when
      `isAuthor`, bound to `deleteComment`, `window.confirm` guard matching
      `DeletePostButton.tsx`
- [x] T010 Wire `Comments` into `app/(authenticated)/posts/[id]/page.tsx` via
      `PostContent.tsx`, passing `postId`, `comments`, `isAuthor`

## Phase 5: Manual verification

Depends on Phase 4. Verified against the E2E Neon branch
(`scripts/run-e2e-dev.sh`) via a scripted Playwright pass, screenshots
inspected directly.

- [x] T011 Post a comment as a reader session; confirm it appears immediately
      and has no delete control
- [x] T012 Post a comment as the author session; delete a comment as the
      author; confirm it disappears for both sessions
- [x] T013 Confirm the comment form is absent from an unpublished post's
      author preview
- [x] T014 Submit a comment body containing `<script>...</script>`; confirm
      it renders as inert visible text, not executed markup
