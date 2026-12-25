# Spec: Offline Editing

## 1. Overview
The author wants to keep writing on a laptop with no internet, such as on a
plane, and have the writing reach the site once back online.

Today the editor does not survive this. Autosave runs every ten seconds, the
request fails, and the whole editor is replaced by the "Something went wrong"
page. The writing is kept on the device and offered back later, but the
author cannot carry on.

This keeps an editor that was opened while online working while offline, and
saves it when the connection returns. It also covers bad connections, such as
plane Wi-Fi that drops in and out, where a save can reach the site and only
the reply is lost.

## 2. Goals
- Losing the connection never takes the editor away.
- Writing done offline is saved without the author doing anything.
- Nothing but a save ever happens later by itself. A Publish click that
  fails is not tried again.
- The author can tell that the writing is not on the site yet.
- A patchy connection never causes a false "changed on another device".

## 3. Non-Goals
- Opening or reloading the editor while offline. That needs an offline copy
  of the site, and is a later spec if this one proves too little.
- Creating a post while offline. One created before leaving can be left blank
  and written in later, as long as its tab stays open.
- Changing photos and videos, searching for places or loading new map areas
  while offline.
- Phones. Nothing stops it working there, but a phone may drop a background
  tab, and the editor then cannot be opened until there is a connection.
- Anything outside the editor, such as readers' replies.

## 4. User Scenarios
- As the author, I upload my photos and open a post in a tab before takeoff.
  On the plane I write, and insert links to those photos. After landing the
  post saves by itself.
- As the author, I do this with three posts, each in its own tab.
- As the author, I close the laptop mid-flight and open it again. The tab is
  still there with my writing, and I carry on.
- As the author, I click a link in the site menu by mistake while offline. I
  am warned that I can't get back to this page until I'm online.
- As the author, I am on Wi-Fi that claims to work but doesn't, and I click
  Publish. I am told it couldn't be done. It does not go out an hour later.
- As the author, I edited the same post on another device while the laptop
  was offline. On reconnecting I get the usual "changed on another device"
  warning, and neither version is overwritten.

## 5. Functional Requirements
When a save cannot reach the site, the system must

- keep the editor open and editable
- keep trying in the background until it saves

While offline, the system must

- keep these working: title, body, preview, inserting photo links, and
  renaming, reordering, removing and picking saved places
- show "Offline. Will save when you're back online." in place of the save
  status, or "Offline. Add a title so this can save." when there is no title
- turn off Save (saving is automatic), Publish, Schedule, Cancel schedule, Move
  to drafts and Delete
- turn off adding, removing and reordering photos and videos, and searching
  for places
- warn before leaving the page, even with nothing unsaved, and keep the
  writing on the device if the author leaves anyway
- never offer to reload the page

When the connection returns, the system must

- save the latest title, body and places, including a change to places alone,
  which autosave normally leaves for the Save button
- turn the controls back on
- refuse the save if the post changed elsewhere, as in
  [015-edit-conflicts](../015-edit-conflicts/spec.md)

When a save reached the site but its reply was lost, the system must
recognise it as this tab's own and carry on saving, not report a conflict.

When Publish or Schedule fails to get a reply, the system must say it
couldn't reach the site, stay in the editor and not repeat it. If it did go
through before the reply was lost, the editor must show that once back
online.

## 6. Non-Functional Requirements
See [constitution.md](../constitution.md). No new dependencies, tables,
columns or routes, and no experimental Next.js settings.

Known limits:

- If the browser itself closes or unloads the tab, the editor can't be
  reopened until there is a connection. The title and body are still offered
  back then. Changes to places are not.
- The browser's Back button cannot be intercepted, so it is not warned about.
- Being offline is noticed when the browser reports it or a request fails.
  Delete, Move to drafts and Cancel schedule clicked just before that still
  give the error page. The title and body stay on the device.

## 7. Key Entities
None. Nothing new is stored.

## 8. Success Criteria
- Typing offline for longer than the autosave interval leaves the editor on
  screen, and after reconnecting the database holds the last thing typed with
  no click from the author.
- A Publish that fails for lack of a connection leaves the post a draft after
  reconnecting.
- A save whose reply is lost, followed by more typing, ends with the newer
  text saved and no conflict warning.
- A save from a tab that really is out of date is still refused.
