# Plan: Offline Editing

## 1. Approach
The editor catches its own failed saves, and autosave tries again. The
alternative was Next.js's experimental `useOffline` setting, which holds
failed requests and repeats them on reconnect. Both were tried on 2026-12-25
with temporary browser tests:

| Case | `useOffline` | Catching in the editor |
|---|---|---|
| Publish clicked offline, then more typing | Published on reconnect, without the later typing | Stayed a draft, all typing saved |
| Reader's reply sent, response lost | Posted twice | Posted once |
| Save sent, response lost | False conflict | False conflict (fixed by section 3) |

The setting repeats any request whose fetch fails, assuming it never reached
the server. That is not true when only the response is lost. It also applies
to the whole site. Don't turn it on.

## 2. Catching a failed save
In `useEditSession`, wrap `saveOrPublishContent` before it goes to
`useActionState`. On a throw:

- `unstable_rethrow` first, so redirects (publishing, a lapsed sign-in) work.
- `unstable_isUnrecognizedActionError`: the site was redeployed and this page
  can never save. Show the existing "Reload" prompt.
- Anything else: return a new `unreachable: true` result. The reducer leaves
  the baseline alone, so the text stays dirty and autosave tries again. For
  Publish and Schedule it also carries an error message to show.

The on-device backup needs no change.

## 3. A save whose reply was lost
The tab still holds the old revision, so its next save would be refused.

- Client: after an unreachable save, keep that exact FormData, with `intent`
  set to `save`. The next attempt sends it again before anything newer. Text
  typed since goes with the save after that, made straight away.
- Server, `lifecycle.save`: when the revision doesn't match, and this is a
  plain save, read the row. If its revision is exactly one ahead and its
  title, body, `skipNotification` and places equal what was submitted, it is
  this save, already stored. Revalidate, and return the stored revision
  without raising it. Anything else is a conflict as now. Places have to
  match because another device may have changed only those. A first attempt
  that died between storing the text and the places therefore reads as a
  conflict, which is rare and loses nothing.

The kept save lives in `save-sender.ts`. Whatever is submitted next (autosave,
Save or Publish) sends it first, takes the revision that comes back, and then
sends the newer text. A Publish or Schedule held up by it for more than ten
seconds is dropped and reported as failed, so it can't go out late. While one is kept, the check for another device's
changes and reordering or removing photos wait, since either would mistake the
stored save for someone else's.

Forcing `intent` to `save` is also what stops a failed Publish repeating. If
that Publish did land, the save matches, and its revalidation brings the
published state to the page.

## 4. Knowing whether we're online
A small hook, `useConnection`, next to `useEditSession`.

- Goes offline on the browser's `offline` event, `navigator.onLine` being
  false on mount, or an unreachable save whose check also fails.
- The check is a `HEAD` of `/robots.txt`, uncached, with a five-second
  timeout. It is a static file the middleware skips.
- While offline it checks every ten seconds, on the `online` event and when
  the tab becomes visible. Success means online, and saves at once if the
  title, body or places have unsaved changes or a save is being kept.

Autosave does not submit while offline. If a save fails but the check
succeeds, the site itself had a problem: show "Couldn't save. Trying again."
and let autosave retry.

The 15-second `stalled` prompt runs the check before showing. Some networks
swallow requests instead of failing them, and Reload there would lose the
editor. If the check fails, go offline instead. The held request fails in the
browser's own time and is then retried as above.

## 5. Screen
- `EditPostForm`: offline status text; Publish, Schedule, Cancel schedule and
  Move to drafts disabled. The status gets its own line above the buttons,
  because beside them a phone cuts it short. Save while offline is disabled
  too, since saving is automatic.
- Delete on the edit page: disabled. `DeletePostButton` gets a `disabled`
  prop, and is rendered by `EditPostClient`, which has the edit session.
- The map's code loads after the page. If the connection drops before then,
  only the map section says it couldn't load.
- `MediaManager`, `PhotoPicker`: add, add from a link, pull from a post,
  remove, drag and retry disabled.
- `LocationPicker`: search disabled. Tapping the map still adds a place, to
  be named by hand.
- `useUnsavedChangesGuard`: a new reason, `offline`, which wins over the
  others: "You're offline, so you can't come back to this page until you have
  a connection. Leave anyway?" It does not call `backup.forget`.

## 6. Testing
- Database test for section 3: a repeated save returns the stored revision
  and raises nothing; a different body, different places, or a revision two ahead, is refused.
- `tests/e2e/offline-editing.spec.ts`, using `context.setOffline` and a route
  that drops one reply: the first three success criteria. The fourth is
  covered by `edit-conflicts.spec.ts`.
- Unit test for the reducer's `unreachable` result.
- By hand: the disabled controls, the leave warning, a sleeping laptop.
