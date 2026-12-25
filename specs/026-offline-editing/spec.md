# Spec: Offline Editing

## 1. Overview
The author wants to keep writing on a laptop with no internet, such as on a
plane, and have the writing reach the site once back online.

Today the editor does not survive this. Autosave runs every ten seconds, the
request fails, and the whole editor is replaced by the "Something went wrong"
page. The writing is kept on the device and offered back later, but the
author cannot carry on.

This keeps an editor that was opened while online working while offline, and
saves it when the connection returns. It uses Next.js's experimental
`useOffline` setting, which holds a failed request and sends it again on
reconnect. A trial on the scratch server showed a save made offline arriving
after reconnecting.

## 2. Goals
- Going offline never takes the editor away.
- Writing done offline is saved without the author doing anything.
- Nothing fires later by surprise. In particular, no post is published and no
  email is sent because of a click made offline.
- The author can tell that the writing has not been saved to the site yet.

## 3. Non-Goals
- Opening or reloading the editor while offline. That needs an offline copy
  of the site, and is a later spec if this one proves too little.
- Creating a post while offline.
- Adding, removing or reordering photos and videos while offline.
- Searching for places or loading new map areas while offline.
- Phones. A phone browser may drop a background tab, after which the editor
  cannot be opened again until there is a connection.

## 4. User Scenarios
- As the author, I upload my photos and open a post in a tab before takeoff.
  On the plane I write, and insert links to those photos. After landing the
  post saves by itself.
- As the author, I do this with three posts, each in its own tab.
- As the author, I close the laptop mid-flight and open it again. The editor
  is still there with my writing.
- As the author, I edited the same post on another device while the laptop
  was offline. On reconnecting I get the usual "changed on another device"
  warning, and neither version is overwritten.

## 5. Functional Requirements
The system must, while the browser is offline

- keep the editor open and editable: title, body, preview, photo links, and
  renaming, reordering, removing and picking saved places
- show "Offline. Will save when you're back online." in place of the save
  status
- keep warning before the tab is closed with unsaved writing
- turn off Publish, Schedule, Cancel schedule, Unpublish and Delete
- turn off adding, removing and reordering photos and videos, and searching
  for places
- not say that saving has stopped responding, or offer to reload

The system must, when the connection returns

- save what was written, including anything typed after a save was already
  waiting
- turn the controls above back on
- refuse the save if the post changed elsewhere, as in
  [015-edit-conflicts](../015-edit-conflicts/spec.md)

## 6. Non-Functional Requirements
See [constitution.md](../constitution.md). No new dependencies, tables or
routes.

The setting applies to the whole site, not only the editor. A reader who taps
a link or sends a reply with no connection will see it wait, then finish on
reconnect, where today it fails.

Known limit: on a network that is connected but has no internet, the browser
does not report being offline until a request fails. If a click on Publish is
the first request to fail, it will still be sent on reconnect.

## 7. Key Entities
None. Nothing new is stored.

## 8. Success Criteria
- Typing offline for longer than the autosave interval leaves the editor on
  screen.
- After reconnecting, the database holds the last thing typed, with no click
  from the author.
- Publish cannot be clicked while offline.
