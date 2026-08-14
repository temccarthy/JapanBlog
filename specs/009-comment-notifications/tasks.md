# Tasks: Comment Notifications Center

Derived from [plan.md](plan.md) and [spec.md](spec.md). Tasks are ordered so each phase's
prerequisites are complete before it starts. `[P]` marks tasks that touch disjoint files and
can be done in any order relative to other `[P]` tasks in the same phase — everything else
is sequential as listed.

## Phase 1: Data model

- [x] T001 `lib/db/schema.ts` — `comments.readAt` nullable timestamp column (plan §1)
- [x] T002 Generate the migration (direct/unpooled connection, per `drizzle.config.ts`),
      including a data-migration statement backfilling every existing row to
      `read_at = now()`; run against both the real DB and the E2E branch
- [x] T003 `lib/actions/comments.ts` `createComment` — stamp `readAt: new Date()` on insert
      when `byAuthor` is true (plan §1)

## Phase 2: Unread query (no DB test harness needed beyond existing patterns)

Depends on Phase 1.

- [x] T004 `lib/notifications.ts` — `getUnreadCommentThreads()`: fetch unread
      (`readAt IS NULL AND deletedAt IS NULL`) comments joined to affected posts, run each
      post's full comment set through the existing `groupComments` helper, filter to unread
      items, shape into `UnreadThread[]` (plan §2)
- [x] T005 [P] `tests/unit/unread-threads.test.ts` — grouping/filtering logic: unread
      top-level only, unread reply under an otherwise-read top-level comment, a mix, zero
      unread

## Phase 3: Server Actions

Depends on Phase 1.

- [x] T006 `lib/actions/comments.ts` `markCommentsRead(ids: string[])` — `requireAuthor()`,
      bulk update where `id = ANY(ids) AND read_at IS NULL`, `revalidatePath("/", "layout")`
      (plan §3)
- [x] T007 [P] `lib/actions/comments.ts` `markCommentUnread(id: string)` — `requireAuthor()`,
      guarded to `byAuthor = false, deletedAt IS NULL`, `revalidatePath("/", "layout")`
- [x] T008 [P] `lib/actions/comments.ts` `markAllCommentsRead()` — `requireAuthor()`, bulk
      update every unread row, `revalidatePath("/", "layout")`

## Phase 4: Post-page UI (scroll-to-read, mark unread, anchors)

Depends on Phase 3.

- [x] T009 `components/Comments.tsx` `CommentRow` — `id="comment-{id}"` on the root element
      (every row, read or unread — needed for anchor links from the dropdown)
- [x] T010 `components/Comments.tsx` `CommentRow` — "Mark unread" button, author-only,
      `!isDeleted && !comment.byAuthor && comment.readAt !== null`, calls
      `markCommentUnread` via form action (plan §5)
- [x] T011 `components/UnreadCommentTracker.tsx` — new client component: one
      `IntersectionObserver` (threshold 0.6) over unread comment ids passed in, 1s idle
      debounce, batches ids into `markCommentsRead`, unobserves claimed elements (plan §4)
- [x] T012 `components/Comments.tsx` — mount `UnreadCommentTracker` when `isAuthor`, passing
      the unread ids present in this post's `comments` prop

## Phase 5: Bell & dropdown

Depends on Phase 2, Phase 4 (anchors).

- [x] T013 `components/icons.tsx` — `BellIcon`, same `Icon` wrapper as the rest of the file
- [x] T014 `components/NotificationBell.tsx` — client component: bell + unread-count badge,
      click-toggled dropdown, "Mark all read" button calling `markAllCommentsRead`, one
      section per `UnreadThread` (post title header linking to `#comment-{topLevelId}`,
      each unread item linking to `#comment-{id}`) (plan §6)
- [x] T015 `app/(authenticated)/layout.tsx` — call `getUnreadCommentThreads()` when
      `isAuthor`, pass result to `TopNav`
- [x] T016 `components/SiteNav.tsx` `TopNav` — accept `unreadThreads` prop, render
      `NotificationBell` beside the hamburger trigger on mobile and in the header row on
      desktop (plan §6)

## Phase 6: Manual verification

Depends on all above. Verified against the E2E Neon branch (`scripts/run-e2e-dev.sh`).

- [x] T017 Post a reader comment, confirm it shows unread in the bell dropdown grouped
      under its post
- [x] T018 Scroll the comment into view on the post page, navigate away and back, confirm
      the badge count dropped and the item is gone from the dropdown
- [x] T019 Click "Mark unread" on that comment, confirm it reappears in the dropdown and
      the badge increments
- [x] T020 Click a dropdown item, confirm it navigates to and scrolls to that comment on
      its post page
- [x] T021 "Mark all read" clears the badge to zero across multiple posts/threads at once
- [x] T022 Delete an unread comment (with and without replies), confirm it drops out of the
      dropdown without needing to be read first
- [x] T023 Confirm the author's own replies never appear in the dropdown
- [x] T024 Confirm the bell/dropdown is reachable (and positioned beside, not inside, the
      hamburger) on a mobile viewport
