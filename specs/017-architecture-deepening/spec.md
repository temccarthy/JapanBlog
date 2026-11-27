# Spec: Architecture Deepening

## 1. Overview
Four refactors that each pull scattered rules behind one module with a small
interface, so the rule is written once and callers can't forget it. Two of
them also fix real bugs that the scattering caused:

- Pasting the same YouTube link twice into one post adds it twice.
- After a photo is reordered or removed, the body's `[caption](photo:N)`
  links can end up pointing at the wrong photo, because the renumbered body
  is saved separately and that save can be skipped.

Implemented in order, one part per commit: A (media attachments), B
(content lifecycle), C (photo links move with the media order), D (edit
session). Each part leaves the app shippable on its own.

Vocabulary used in the plan: a module's interface is what callers see; its
implementation is what's behind it. A deep module hides a lot of behavior
behind a small interface. A seam is the place where one module calls
another. Locality means a rule lives in one place.

## 2. Goals
- Every way of adding media to a post goes through one attach path that
  reuses existing rows and never attaches the same photo or video twice.
- Removing media, one item or a whole post's worth, always cleans up
  orphaned photos, videos and blobs without the caller having to remember.
- Publishing rules (title required, which date to keep, clearing a
  schedule) and the content URLs are written once.
- An item's kind (post or gallery) is read from its row, never trusted from
  the caller.
- The body's photo links are renumbered on the server in the same operation
  that reorders or removes the media, so body and media order can't drift.
- The edit screen's saved-vs-typed state lives in one module, with a pure,
  unit-tested core.

## 3. Non-Goals
- Any change to what the author types or sees in the body. Photo links stay
  `[caption](photo:N)`. See section 9 for the alternative.
- Counting location edits as "unsaved changes" for autosave, the
  leave-page warning, or the "All changes saved" label. See section 9.
- Database migrations. None are needed. A uniqueness index on post_media is
  listed in section 9 as an option, not planned.
- Sweeping every hand-built `/posts/${id}` link in the app onto the shared
  path helpers. Only the lifecycle code and the two sites that branch on
  kind move.
- Media conflicts between two devices changing the same post's media in the
  same instant (unchanged from 015's non-goal).

## 4. User Scenarios
- As the author, I paste a YouTube link, then paste it again by accident. I
  still see one video tile, and the post has one video.
- As the author, I drag photo 3 to the front of a post whose body links to
  it. The body link follows the photo, and a reader who opens the post a
  second later sees the link on the right photo, even if I had unsaved
  typing at that moment.
- As the author, I reorder photos on my laptop, then pick up the phone tab I
  left open. It shows the new order and the renumbered links, or tells me
  the post changed elsewhere if I had typed on the phone.
- As the author, I move a location pin, save, switch tabs and come back
  after editing on another device. The tab quietly loads the latest instead
  of showing the conflict banner.
- As the author, nothing else about editing, publishing, scheduling or
  deleting looks or behaves differently.

## 5. Functional Requirements

### Part A: Media attachments
The system must
- attach uploaded photos, existing photos, YouTube videos and outside images
  through one path that reuses an existing photo or video row on a
  duplicate key instead of failing
- return the existing attachment, never a new one, when the photo or video
  is already attached to that post or gallery
- clean up photos and videos nothing references any more whenever post
  media is removed, including when a whole post or gallery is deleted
- keep every existing Server Action's name, arguments and return shape, and
  keep requireAuthor() as each action's first line

### Part B: Content lifecycle
The system must
- write the publish rules once, shared by Publish, Save-and-publish and the
  scheduled-publish job
- build edit, public and list URLs in one place
- read an item's kind from its row for notifications and cache
  revalidation, so publishing a gallery through any entry point sends the
  gallery email and refreshes gallery pages
- decide "can this viewer see this item" in one helper used by both detail
  pages, which still re-check the session themselves
- keep the core in a module that is not a "use server" file, so no
  kind-taking or check-free function is a callable endpoint

### Part C: Photo links move with the media order
The system must
- rewrite the stored body's photo links in the same database statement that
  reorders or removes media, and bump the revision when the body changed
- return the new order, body and revision so the open tab adopts them as
  its saved baseline, and keep its own unsaved text renumbered the same way
- leave the tab in the conflict state, rather than adopting, when the
  server's saved version was newer than the tab's (another device saved)
- never let the tab's own save race its own media change into a false
  conflict

### Part D: Edit session
The system must
- keep every field's saved baseline (title, body, locations, revision), the
  conflict state, autosave and the freshness check in one module
- treat a location change that has since been saved as saved, so the
  freshness check reloads in place instead of showing the conflict banner
- keep every other visible behavior of the edit screen identical

## 6. Non-Functional Requirements
See [constitution.md](../constitution.md). No new tables, columns, routes or
dependencies. No new paid services. Targeted tests only: unit tests for the
pure order and edit-session logic, and two small e2e specs for the
data-integrity paths (duplicate attach, body remap without a self-conflict).
Defense in depth stays: every Server Action and role-dependent page keeps
its own requireAuthor()/getSession() check.

## 7. Key Entities
- **Attachment**: a post_media row. Its id is the key the editor uses for
  reorder, remove and drag-and-drop.
- **Attach source**: what is being attached: an uploaded blob photo, an
  existing photo, a YouTube link, or an outside image link.
- **Media order change**: the result of a reorder or remove: the order
  before and after, the stored body and revision after, and the revision the
  change was based on.
- **Edit session**: the editor's typed fields, saved baseline, revision,
  conflict state and in-flight media changes.

## 8. Success Criteria
- Pasting the same YouTube link twice in one post leaves one post_media row
  and one tile (e2e).
- Removing a linked photo rewrites the stored body and bumps the revision in
  one step, and the same tab can save right after without a conflict (e2e).
- publishContent on a gallery id sends the gallery notification path and
  revalidates /galleries paths (by construction: there is no kind argument).
- The edit-session reducer's freshness decision reloads after a saved
  location change and warns after an unsaved one (unit).
- All existing unit tests and the full e2e suite pass after each part.

## 9. Needs Human Decision
None of these are planned. Each changes what the author sees or needs a
migration, so it waits for a yes.

1. **Stable attachment-id links (UX change).** Store body links as
   `[caption](media:<attachment id>)` so reordering never touches the body.
   The author would see long ids in the body instead of `photo:3`, could no
   longer hand-type a number, and existing bodies would need a one-time
   rewrite. A hidden variant (show `photo:N` in the editor, store ids,
   translate on load and save) keeps the UX but adds a translation layer
   that must be exact in both directions. Recommendation: keep positional
   links with Part C's server-side remap.
2. **Location edits count as unsaved changes (UX change).** Today a
   location-only change doesn't trigger autosave or the leave-page warning,
   and the bar still says "All changes saved". Part D makes this a
   one-line change in the session module if wanted.
3. **Save buttons briefly disabled during a media change (minor UX).**
   Part C disables Save, Publish and Schedule for the moment a reorder or
   remove is being written (usually well under a second), the same way they
   are disabled during any save. That's what stops the tab's own save from
   racing its own media change. Planned as the default; flagging it because
   it is visible.
4. **Galleries get their photo links remapped too (behavior change, mostly
   invisible).** Part C's server remap is kind-agnostic, so a gallery
   description with hand-typed `photo:N` links now follows reorders. Today
   only posts do. Planned as the default.
5. **post_media uniqueness index (migration).** A partial unique index on
   (post_id, photo_id) and on (post_id, video_id) would make "attached at
   most once" a database guarantee instead of an app-code one. It needs a
   migration, and any duplicate video rows the current bug already created
   must be cleaned up first. Part A's tasks include a read-only query the
   human can run to see whether any exist.
6. **Scheduled publish date vs. republish date.** A published item moved to
   drafts and then scheduled publishes with the scheduled time, not its
   original date (a manual republish restores the original date). Part B
   preserves this exactly. Say if it should change.
