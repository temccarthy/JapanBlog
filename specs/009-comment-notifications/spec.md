# Spec: Comment Notifications Center

## 1. Overview
A bell icon in the top bar, visible to the author from anywhere on the site,
that opens a dropdown of comments and replies the author hasn't looked at
yet. Right now the only way to notice a new comment is to stumble across it
on a post page or (per [003-subscriptions](../003-subscriptions/spec.md)) get
an email at whatever cadence is configured — there's no durable "what have I
not looked at yet" view. This gives the author one place to catch up, and a
way to click straight through to any comment still waiting on a reply.

## 2. Goals
- The author can see, from anywhere on the site, which comments/replies they
  haven't read yet.
- Viewing a comment on its post page (scrolling it into view) marks it read
  automatically — no separate "mark read" action needed.
- The author can deliberately mark an already-read comment back as unread,
  as a reminder to reply to it later.
- Clicking a comment in the notification list takes the author straight to
  it on its post page.
- The author can clear the whole list in one action when it's grown long.

## 3. Non-Goals
- No email digest or any other email delivery for this feature — it's
  in-app only. Email notifications for new comments are already covered by
  003-subscriptions' author comment-frequency setting and are unaffected by
  this spec.
- No reader-facing read/unread state — this is an author-only concept.
  Readers never see read/unread indicators.
- No per-comment reply shortcut from the dropdown — clicking a comment
  navigates to it on the post page; replying still happens there.

## 4. User Scenarios
- As the author, I open the bell icon dropdown from any page and see every
  comment/reply I haven't read yet, newest first.
- As the author, I scroll through a post's comments and they're
  automatically marked read as they come into view — I don't have to do
  anything extra.
- As the author, I click an unread comment in the dropdown and land on that
  comment on its post page.
- As the author, I see a comment I already read but want to come back to,
  and mark it unread again from the comment itself so it reappears in the
  dropdown.
- As the author, after catching up on a long list, I clear it all at once
  with a "mark all read" action instead of scrolling to every post.

## 5. Functional Requirements
The system must
- track, per comment/reply, whether the author has read it.
- treat every comment and reply not authored by the author (`byAuthor =
  false`) as unread by default when created.
- never mark the author's own comments/replies (`byAuthor = true`) as
  unread — they're excluded from the notification list entirely.
- mark a comment/reply read when it's scrolled into view on its post page
  during an authenticated author session.
- show an unread-count indicator on the bell icon.
- list all unread comments/replies in the dropdown, grouped by post/comment
  thread rather than as a flat list, each linking to that comment on the
  post page.
- let the author explicitly mark a previously-read comment/reply back as
  unread, from a control on the comment itself.
- let the author mark every unread comment/reply read in one action.
- keep read/unread state consistent across devices/sessions, since there's
  a single shared author login rather than per-device local state.

## 6. Non-Functional Requirements
- The bell icon and its dropdown must be reachable from every authenticated
  page, not just the admin area, per constitution's mobile/desktop
  responsiveness requirement. On mobile it sits beside the hamburger
  trigger, not inside the hamburger menu itself.
- Marking comments read as they scroll into view must not visibly lag or
  jank the post page (batched/debounced writes, not one request per
  comment per scroll tick).
- The unread count/list only needs to be fresh as of each page
  load/navigation — no live polling or push updates required.

## 7. Key Entities
- **Comment/reply read state** — a per-comment marker of whether the author
  has read it. Applies to both top-level comments and replies (both live in
  the existing `comments` table).

## 8. Success Criteria
- A new reader comment appears as unread in the bell dropdown without a
  page reload (next navigation/poll picks it up).
- Scrolling a post page with unread comments clears them from the dropdown
  without the author doing anything else.
- Marking a comment unread makes it reappear in the dropdown and increments
  the bell's count.
- Deleting a comment removes it from the unread list if present.
- "Mark all read" empties the dropdown and zeroes the bell count in one
  action.

## 9. Open Questions
- None currently. Comments that exist before this feature ships are
  treated as already read (no backfill flood on launch), decided as the
  reasonable default rather than a dedicated question.
