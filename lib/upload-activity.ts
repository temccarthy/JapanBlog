// Per-post count of photo uploads still running in this tab, so
// DraftCleanupWatcher doesn't delete a draft out from under them.
//
// A new draft counts as empty (no title, no media) until its first photo
// is saved, and a big batch can take minutes to get there. Leaving the
// page by client-side navigation doesn't stop the uploads, since their
// promises outlive the unmounted editor. Without this, the cleanup
// deleted the draft, the uploads finished anyway, and every photo landed
// in Blob with no post to save to.
//
// Module state is per tab, which is the right scope: the uploads run in
// this tab, and only this tab's watcher can be racing them.

const active = new Map<string, number>();
const idleWaiters = new Map<string, Array<() => void>>();

// Call when an upload starts; call the returned function exactly once when
// it ends, however it ends.
export function beginUpload(postId: string): () => void {
  active.set(postId, (active.get(postId) ?? 0) + 1);
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    const left = (active.get(postId) ?? 1) - 1;
    if (left > 0) {
      active.set(postId, left);
      return;
    }
    active.delete(postId);
    const waiters = idleWaiters.get(postId) ?? [];
    idleWaiters.delete(postId);
    for (const resolve of waiters) resolve();
  };
}

export function uploadsInFlight(postId: string): boolean {
  return active.has(postId);
}

// Resolves once no upload for this post is running (immediately if none is).
export function whenUploadsIdle(postId: string): Promise<void> {
  if (!active.has(postId)) return Promise.resolve();
  return new Promise((resolve) => {
    idleWaiters.set(postId, [...(idleWaiters.get(postId) ?? []), resolve]);
  });
}
