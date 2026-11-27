# Spec: Edit Conflicts Across Devices

## 1. Overview
The author writes on desktop and adds photos on a phone. A phone tab left
open still holds the text it loaded hours ago, and the next save from it,
often an autosave triggered by inserting a photo link, silently writes that
old text over the newer desktop writing. Saves are currently last-write-wins.

This adds two things. A save from a tab that loaded an older version is
refused instead of overwriting. And an edit tab that comes back into view
checks for a newer version and pulls it in, so the refusal rarely has to
happen.

## 2. Goals
- No save ever overwrites writing the saving tab hasn't seen.
- Switching devices mid-post just works in the common case: the returning
  tab quietly shows the latest version.
- When a conflict does happen, the author's local text stays on screen so it
  can be copied before loading the latest.

## 3. Non-Goals
- Merging two versions automatically.
- Revision history or undo of past saves.
- Live, simultaneous co-editing.
- Conflicts on photo order. Media is saved directly per action, not through
  the form, and is out of scope here.

## 4. User Scenarios
- As the author, I write on desktop, then open the phone tab I left open
  yesterday. It shows today's writing within a moment, with a short note
  saying it was updated, and I add photos.
- As the author, I typed on the phone before it noticed the desktop changes.
  It tells me the post changed on another device and stops saving. I copy
  what I typed, load the latest, and paste it back where I want it.
- As the author, I edit on one device only. Nothing about saving looks or
  behaves differently.

## 5. Functional Requirements
The system must
- record a revision number on each post or gallery that goes up with every
  content save
- send the revision a tab loaded with every save, and refuse the save
  (writing nothing) when the stored revision differs
- treat a save with no revision, such as from a tab opened before this
  shipped, as a conflict
- on refusal, keep the tab's text, show that the item changed on another
  device, and offer to load the latest version
- stop autosave and disable Save, Publish and Schedule in a conflicted tab
- when an edit tab becomes visible again, check the stored revision; if it
  is newer and the tab has no unsaved changes, load the latest content in
  place without a full page reload and say so briefly
- if it is newer and the tab has unsaved changes, show the conflict state
  instead of replacing anything
- ask before discarding unsaved local changes when loading the latest

## 6. Non-Functional Requirements
See [constitution.md](../constitution.md). One integer column, no new
tables, routes or dependencies. The visibility check is a single tiny query,
runs only on the edit page, and never blocks rendering. The new read action
re-checks the author session itself.

## 7. Key Entities
- **Revision** — an integer `revision` on `posts`, starting at 0, bumped by
  one on each successful content save (title, body, locations, notification
  setting). Publish, schedule and unpublish don't change it.

## 8. Success Criteria
- Two tabs on the same post: saving in the second after the first saved is
  refused, and the database keeps the first tab's text.
- A clean tab that becomes visible after another tab saved shows the new
  text without a page reload.
- Saving repeatedly from a single tab never reports a conflict.
