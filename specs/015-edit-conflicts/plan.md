# Plan: Edit Conflicts Across Devices

## 1. Schema
Add `revision integer NOT NULL DEFAULT 0` to `posts`. A dedicated counter
rather than `updatedAt`, because publish, schedule, cancel-schedule and
unpublish all bump `updatedAt` from the same tab and would cause false
conflicts. One additive migration, applied to the E2E branch here and to prod
by the human. Prod must be migrated before this code deploys.

## 2. Save
`saveOrPublishContent` reads a `revision` form field. The posts UPDATE adds
`AND revision = <expected>` and sets `revision = revision + 1`, returning the
new value. That conditional UPDATE is the atomic gate: of two racing saves
from the same revision, only one matches. Zero rows matched means either the
row is gone (existing "no longer exists" error) or a conflict, returned as
`{ conflict: true, error }` before the locations write runs. A missing or
non-integer field is a conflict. Success returns `savedRevision`.

## 3. Freshness check
`getContentRevision(id)` in `lib/actions/content.ts`: `requireAuthor()`, then
select `revision` (null if the row is gone). `EditPostClient` calls it on
`visibilitychange` to visible and on `pageshow` from the back/forward cache.
It skips while a save is in flight and re-reads the form's state after the
await, so a save of its own that lands mid-check isn't mistaken for another
device.

Newer and clean (no unsaved title/body, locations unchanged since load) →
reload in place. Newer and dirty → conflict state.

## 4. Reloading in place
A new client wrapper, `EditPostSync`, sits between the page and
`EditPostClient`. To reload it records the revision it's waiting for, makes
the form read-only, and calls `router.refresh()`. When the refreshed props
carry that revision it bumps a `key`, remounting `EditPostClient` with fresh
title, body, media and locations, and shows "Updated with changes from
another device" for a few seconds. Own saves never set the waiting revision,
so their revalidation doesn't remount mid-typing.

## 5. Form UI
`EditPostForm` keeps the last-saved revision in its baseline (advanced from
`savedRevision`) and submits it as a hidden field. Conflicted (save refused,
or the check found a newer version while dirty): an inline banner in the
bottom bar with "Load latest version", autosave skipped, Save/Publish/
Schedule disabled. Load latest confirms first when dirty.

## 6. Testing
One e2e spec for the security-adjacent data-loss path: two pages on one
post, the stale save is refused and the DB keeps the first text; a clean tab
picks up the newer text on becoming visible. Everything else checked by hand.
