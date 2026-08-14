# Plan: Comment Notifications Center

Technical plan for [spec.md](spec.md). See [constitution.md](../constitution.md)
for cross-cutting principles, [001-japan-blog-mvp/plan.md](../001-japan-blog-mvp/plan.md)
for the stack this builds on, and [005-threading/plan.md](../005-threading/plan.md)
for the one-level comment/reply shape this reads. No new infra, dependencies, or
tables — this is entirely a new column on `comments` plus new Server Actions/UI.

## 1. Data Model

**`comments`** — one new column:
- `readAt` — `timestamp` with timezone, nullable. Null means unread. Author's own
  comments (`byAuthor = true`) are stamped `readAt = now()` at insert time in
  `createComment` — the author obviously already knows about their own words, and
  stamping at write time means every query that needs "unread" can filter on
  `readAt IS NULL` alone, with no separate `byAuthor` check required to keep them
  out of the list. Reader-authored rows insert with `readAt` left null (unread by
  default), matching spec §5.

**Migration** — adds the column, then backfills every existing row (`UPDATE
comments SET read_at = now() WHERE read_at IS NULL`) in the same migration, so
nothing already on the site floods the dropdown on launch (spec §9's decided
default).

No new table: unlike 003-subscriptions' reader-facing subscriber list, there's
exactly one author and no per-device state to track, so a single nullable
timestamp column carries the whole feature.

## 2. Reading: Unread Query & Grouping (`lib/notifications.ts`)

`getUnreadCommentThreads()` — author-only, called from the authenticated layout:

```ts
type UnreadThread = {
  postId: string;
  postTitle: string;
  topLevelId: string; // anchor target if the top-level comment itself is unread,
                       // or the thread this reply belongs under otherwise
  items: { id: string; authorName: string; body: string; createdAt: Date }[];
};
```

Query: all `comments` rows where `readAt IS NULL AND deletedAt IS NULL`, joined
to `posts` for the title, plus (for any unread reply) its top-level parent's id
—reusing `groupComments`' shape rather than a second grouping function: fetch
every comment for each affected post (same as `createComment`'s reply-resolution
query already does) and run it through `groupComments`, then filter each
top-level/reply pair down to just the unread ones. Grouped by `(postId,
topLevelId)` into one `UnreadThread` per thread, each with its unread items in
`createdAt` order. Threads across different posts keep their own groups; a post
with two separate unread top-level comments produces two groups.

## 3. Server Actions (`lib/actions/comments.ts`)

All three `requireAuthor()`-gated, all call `revalidatePath("/", "layout")`
(confirmed via Next's own docs as the documented way to purge every cached path
at once — necessary here because, unlike every existing action in this file,
these need to refresh a component, the bell, that renders on every route, not
just the one post page the action happened to run from):

- **`markCommentsRead(ids: string[])`** — bulk `UPDATE comments SET read_at =
  now() WHERE id = ANY(ids) AND read_at IS NULL`. Called by the scroll tracker
  (§4) with a batch of ids, debounced client-side rather than one call per
  comment per scroll tick (spec §6).
- **`markCommentUnread(id: string)`** — sets `read_at = null` for one comment.
  Guarded to `byAuthor = false, deleted_at IS NULL` rows only — there's no UI
  path to reach this for a deleted or author-owned comment (§5's Delete button
  and this new button are mutually exclusive in `CommentRow`), but the guard
  keeps the action correct even against a hand-crafted request.
- **`markAllCommentsRead()`** — bulk `UPDATE comments SET read_at = now() WHERE
  read_at IS NULL` (no id list — every unread row, across every post).

## 4. Scroll-to-Read Tracking (`components/UnreadCommentTracker.tsx`)

A small client component, mounted once inside `Comments.tsx`, author-session
only (`isAuthor` — already a prop `Comments` receives). Given the list of
currently-unread comment ids on this post (passed down from the server-rendered
page, which already loads full comment rows including `readAt`):

- One `IntersectionObserver` (threshold `0.6`) created on mount, observing a
  ref on each unread `CommentRow`'s root element (rows get `id={`comment-
  ${comment.id}`}` regardless of read state, for anchor-linking too — §6).
- Ids that intersect get added to a pending `Set`; a 1s idle debounce timer
  flushes the pending set through `markCommentsRead`, then `unobserve`s those
  elements (no need to keep watching a comment once it's claimed read).
- Read comments never re-mount as unread within the same page load (the row's
  local `readAt` isn't re-derived from a prop change — this tracker only ever
  moves ids from "unread, observed" to "claimed", it doesn't reflect a
  round-trip back into the read comment's own display, which per spec has no
  visible unread/read styling difference on the post page itself — only the
  bell dropdown shows read state).
- Because the Server Action calls `revalidatePath("/", "layout")`, the bell
  updates on the *next* navigation. It won't visibly update while the author
  stays on the same post page mid-scroll — acceptable per spec §6's explicit
  "no live polling" requirement; the badge catching up on next navigation is
  the documented behavior, not a bug to route around.

## 5. Mark Unread Button (`components/Comments.tsx`)

`CommentRow` gets one more conditional action, alongside the existing
author-only Delete button: when `isAuthor && !isDeleted && !comment.byAuthor &&
comment.readAt !== null`, a small "Mark unread" button, same visual weight as
Delete, calling `markCommentUnread(comment.id)` via a form action (same pattern
as Delete — no confirm dialog needed, this isn't destructive). Comments that are
already unread don't show the button (nothing to toggle back).

## 6. Bell & Dropdown (`components/NotificationBell.tsx`, `SiteNav.tsx`)

- `AuthenticatedLayout` (`app/(authenticated)/layout.tsx`) calls
  `getUnreadCommentThreads()` when `isAuthor`, passes the result into `TopNav`
  as a new `unreadThreads` prop. This is a plain server-fetched prop, not a
  client fetch — consistent with how `isAuthor` itself already flows down, and
  gives "fresh as of page load/navigation" for free from Next's normal dynamic
  rendering (this project doesn't enable Cache Components, so `layout.tsx`
  already re-runs server-side on every navigation — confirmed against
  `node_modules/next/dist/docs`, not assumed).
- `TopNav` renders `<NotificationBell threads={unreadThreads} />` next to (not
  inside) the hamburger trigger on mobile, and in the header row next to the
  nav links on desktop — visible on every authenticated page per spec §6,
  independent of the hamburger's open/closed state.
- `NotificationBell` — client component. A `BellIcon` (new addition to
  `components/icons.tsx`, same `Icon` wrapper as every other icon there) with a
  small count badge (total unread items across all threads; 0 hides the badge
  and renders a plain bell). Click toggles a dropdown panel (same
  open/close-on-navigate pattern `TopNav`'s own mobile menu already uses —
  reused here rather than a new approach).
- **Dropdown contents**: one section per `UnreadThread`, header = post title
  (linking to `/posts/{postId}#comment-{topLevelId}`), listing each unread
  item (author name + truncated body) as its own link to
  `/posts/{postId}#comment-{id}`. A "Mark all read" button at the top of the
  panel calls `markAllCommentsRead()`.
- **Anchor scrolling**: `CommentRow`'s root element already carries `id=
  "comment-{id}"` (§4), plus `scroll-mt-20` so the sticky top header doesn't
  cover it once scrolled into view; the browser's native same-page-navigation
  scroll handles bringing it into view with zero extra JS. No custom
  highlight effect — out of scope per spec (only "takes the author straight
  to it" is required, not a visual flourish).
- **Correction found during manual verification, not anticipated above**:
  §6's "already re-runs server-side on every navigation" claim is true for a
  *hard* navigation but not a client-side `<Link>` transition — confirmed
  against this project's own bundled Next docs (`staleTimes.md`): "shared
  layouts won't automatically be refetched on every navigation, only the
  page segment that changes." Since the bell renders in the shared
  `(authenticated)` layout, ordinary client-side navigation never re-invoked
  it, so a comment created in a *different* browser session (the actual
  scenario this needs to handle — a reader commenting while the author is
  elsewhere) never reached the bell without a hard reload. Fixed two ways:
  (1) `markCommentsRead`/`markCommentUnread`/`markAllCommentsRead` now pair
  their `revalidatePath` with an explicit client-side `router.refresh()`
  call at each call site (`UnreadCommentTracker`, `CommentRow`,
  `NotificationBell`), since `revalidatePath`'s "updates the UI immediately"
  behavior only applies when the current route *is* the revalidated path,
  not a shared layout rendered alongside a different page. (2)
  `NotificationBell` also self-refetches via a new client-callable action,
  `fetchUnreadCommentThreads` (`lib/actions/comments.ts`), on every
  `usePathname()` change — this is what actually picks up another session's
  new comment on the author's next navigation, independent of (1). Sitting
  idle on one page with no navigation still requires a reload to see a
  brand-new comment from elsewhere; live polling for that case was proposed
  and explicitly declined.

## 7. Testing

Per constitution principle 5 (targeted testing):

- **Unit (Vitest)**: `getUnreadCommentThreads`' grouping logic is exercised
  indirectly through `groupComments` (already unit tested in
  `tests/unit/group-comments.test.ts`) — the new grouping/filtering step added
  in §2 gets its own test file (`tests/unit/unread-threads.test.ts`) covering:
  a post with only unread top-level comments, only unread replies under an
  otherwise-read top-level comment, a mix, and zero unread.
- **E2E (Playwright)**: not security-critical (this is an author-only,
  already-behind-the-gate feature, not a new public route or auth boundary),
  so per the constitution's "everything else verified manually" default, this
  is manual-only rather than a new Playwright spec.
- **Manual** (`scripts/run-e2e-dev.sh`, author fixture login): post a reader
  comment, confirm it shows unread in the bell; scroll it into view on the
  post page, confirm the badge count drops after navigating away and back;
  mark it unread again from the comment row, confirm it reappears in the
  dropdown; click a dropdown item, confirm it lands on and scrolls to that
  comment; "Mark all read" clears the badge to zero; delete an unread comment,
  confirm it drops out of the dropdown without needing to be read first.

## 8. Open Questions

- None currently.
