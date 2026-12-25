# Plan: Offline Editing

## 1. Setting
`experimental: { useOffline: true }` in `next.config.ts`. Read
`node_modules/next/dist/docs/01-app/02-guides/offline-support.md` first.
With it, a Server Action that cannot reach the server stays pending instead
of throwing, and runs once when the connection returns.

## 2. Editor session
`useEditSession` reads `useOffline()` from `next/offline` and returns it as
`offline`, so the components have one source.

- The 15-second `stalled` timer does not run while offline. It starts afresh
  on reconnect.
- Autosave needs no change. The first save made offline stays pending, which
  already stops a second from stacking on it. The next interval after it
  lands saves anything typed since.
- The unsaved-changes warning and the on-device backup need no change.

The freshness check (`getContentRevision`) now waits instead of failing when
offline, so update its "Offline or the session lapsed" comment. The server's
revision check still stands behind it.

## 3. Controls
- `EditPostForm`: the offline message replaces the status line. Publish,
  Schedule, Cancel schedule and Unpublish are disabled. Save stays on unless
  a save is already waiting.
- Delete (`components/DeletePostButton.tsx` on the edit page): disabled.
- `MediaManager` and `PhotoPicker`: add, add from a link, pull from a post,
  remove and drag are disabled. Inserting a link to a photo stays on.
- `LocationPicker`: search is disabled.

A photo upload already running when the connection drops goes straight to
Blob, which the setting does not cover. Its existing failure handling stays.

## 4. Testing
One e2e spec, `tests/e2e/offline-editing.spec.ts`, using
`context.setOffline`: type, wait past the autosave interval, check the editor
is still there and Publish is disabled, type more, reconnect, and check the
database. It also guards against a Next.js upgrade changing the experimental
setting. The disabled photo and place controls are checked by hand.

Run `npm run test:all` before asking to push, since the setting is site-wide.
