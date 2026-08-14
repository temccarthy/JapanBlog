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

## Phase 6: Author marking, comment counts, rate limiting

Derived from plan §5a. Depends on Phase 3 (extends the same table/action).

- [x] T015 `lib/db/schema.ts` — `comments.byAuthor` (boolean, not null,
      default `false`); `comment_attempts` table (`ip`, `createdAt`)
- [x] T016 Generate and run the migration against both the real DB and the
      E2E branch
- [x] T017 [P] `lib/comment-rate-limit.ts` — `isRateLimited()` pure cadence
      check; `tests/unit/comment-rate-limit.test.ts` unit tests
- [x] T018 `lib/actions/comments.ts` `createComment` — IP-based rate-limit
      check before other work; stamp `byAuthor` from `session.role` at
      insert
- [x] T019 [P] `lib/comments.ts` — `getCommentCountsByPost(postIds)`,
      batched grouped count query
- [x] T020 `components/Comments.tsx` — "Author" badge on comments where
      `byAuthor` is set
- [x] T021 `app/(authenticated)/admin/page.tsx` — comment count per row
- [x] T022 `tests/e2e/db-helpers.ts` — `resetDb()` also clears
      `comment_attempts` (not FK-linked to posts, so post cleanup doesn't
      cascade it away)

## Phase 7: Manual verification (Phase 6)

- [x] T023 Post as the author; confirm the "Author" badge renders; confirm
      it does not appear on reader-posted comments
- [x] T024 Confirm the admin list shows the correct singular/plural comment
      count per post, and no count on posts with zero comments
- [x] T025 Post 8 comments in quick succession as a reader; confirm the 9th
      is rejected with a rate-limit error and not inserted; confirm a
      normal-paced conversation (well under the threshold) is unaffected

## Phase 8: E2E coverage (added; see plan §5's "Revised" note)

- [x] T026 [P] `tests/e2e/db-helpers.ts` — `createTestComment()` fixture
      helper (direct insert, bypassing createComment, matching
      `createTestPost`'s pattern)
- [x] T027 [P] `tests/e2e/comment-soft-delete.spec.ts` — deleting a comment
      with replies shows "[deleted]" and keeps replies visible; deleting a
      childless comment removes it entirely
- [x] T028 [P] `tests/e2e/comment-rate-limit.spec.ts` — the threshold-th
      attempt is rejected with the rate-limit error; everything under the
      threshold succeeds

## Phase 9: Rate-limit atomicity fix (code review finding)

- [x] T029 `lib/db/index.ts` — export `rawSql` (the underlying Neon
      client), needed for a real `Serializable` transaction that
      Drizzle's own `db.transaction()` can't provide on neon-http
- [x] T030 `lib/actions/comments.ts` — rate-limit check-and-insert now
      runs as one `Serializable` transaction via
      `rawSql.transaction([...], { isolationLevel: "Serializable" })`;
      catches `40001` (serialization_failure) and treats it as
      rate-limited
- [x] T031 `tests/e2e/comment-rate-limit-concurrency.spec.ts` — fires a
      genuine concurrent burst (browser, same IP) and asserts total
      accepted comments never exceeds the threshold; empirically
      confirmed this fails intermittently against the pre-fix code and
      passes reliably against the `Serializable` fix
