// The edit screen's photos and videos: the list, the uploads, the order in
// which changes reach the server, and undoing the ones that fail
// (024-architecture-deepening-2/plan.md Part E). No React and no network:
// everything outside comes in through `ports` (the real set is
// app/(authenticated)/admin/posts/[id]/edit/media-ports.ts), and
// getSnapshot/subscribe fit useSyncExternalStore.
//
// It outlives a reload of the edit screen, so running and failed uploads
// survive one (see EditPostSync).
//
// The list is changed here at once, since the resulting state is always
// known, and a failed change is undone here. Deliberately NOT synced via
// router.refresh(): that re-fetches this segment's RSC payload and
// reconciles it into the live tree through the same mechanism used for
// initial hydration, which fights an in-flight optimistic update and throws
// spurious "hydrated but didn't match" warnings.

import { firstLink } from "@/lib/first-link";
import type { MediaItem, MediaOrderChange } from "@/lib/media";
import { parseYouTubeId } from "@/lib/youtube";

export interface UploadJob {
  jobId: string;
  fileName: string;
  status: "hashing" | "encoding" | "uploading" | "saving" | "error";
  error?: string;
}

export interface MediaSnapshot {
  items: MediaItem[];
  jobs: UploadJob[];
  // Whether any upload is running (a failed one isn't).
  uploading: boolean;
  // Why the last reorder or removal was undone, if it was.
  error: string | null;
}

// The calls to the outside.
export interface MediaPorts {
  hash: (file: File) => Promise<string>;
  findByHash: (hash: string) => Promise<{ id: string } | null>;
  encode: (file: File) => Promise<{ full: Blob; thumb: Blob }>;
  // Returns the stored file's URL.
  upload: (path: string, blob: Blob) => Promise<string>;
  insertPhoto: (
    postId: string,
    fullUrl: string,
    thumbUrl: string,
    hash: string,
  ) => Promise<MediaItem>;
  // Null when the photo is gone.
  attachExisting: (postId: string, photoId: string) => Promise<MediaItem | null>;
  attachVideo: (postId: string, url: string) => Promise<MediaItem>;
  attachOutsideImage: (
    postId: string,
    url: string,
  ) => Promise<{ ok: true; item: MediaItem } | { ok: false; error: string }>;
  reorder: (postId: string, ids: string[]) => Promise<MediaOrderChange | null>;
  remove: (postId: string, id: string) => Promise<MediaOrderChange | null>;
  // Rethrows a sign-in redirect, which must reach Next. Nothing here may
  // swallow what it throws.
  describeError: (error: unknown, fallback: string) => string;
}

// The edit session's side of a reorder or removal: keeps the typed and the
// stored body's [caption](photo:N) links on their photos (useEditSession).
export interface MediaSync {
  remapLocal: (oldIds: string[], newIds: string[]) => void;
  commitMediaChange: (
    assumedOld: string[],
    run: () => Promise<MediaOrderChange | null>,
  ) => Promise<void>;
}

export type MediaSession = ReturnType<typeof createMediaSession>;

const idsOf = (items: MediaItem[]) => items.map((item) => item.id);

// Puts `item` back where it was among `before`: right after the nearest
// earlier neighbour that's still there. By neighbour, not by index or from a
// snapshot, so other changes made since stay as they are.
function putBack(items: MediaItem[], item: MediaItem, before: string[]): MediaItem[] {
  const rest = items.filter((other) => other.id !== item.id);
  const earlier = before.slice(0, before.indexOf(item.id)).reverse();
  const neighbour = earlier.find((id) => rest.some((other) => other.id === id));
  const at = rest.findIndex((other) => other.id === neighbour) + 1;
  return [...rest.slice(0, at), item, ...rest.slice(at)];
}

// Sessions with an upload or a change still running. Leaving the editor
// doesn't stop them, and coming back makes a new session, so one post can
// have several. Per tab, which is the right scope: the uploads run in it.
const busySessions = new Set<{ postId: string; whenIdle: () => Promise<void> }>();

const busyFor = (postId: string) =>
  [...busySessions].filter((session) => session.postId === postId);

export function isPostBusy(postId: string): boolean {
  return busyFor(postId).length > 0;
}

// Resolves once no session of this post has anything running.
export async function whenPostIdle(postId: string): Promise<void> {
  while (isPostBusy(postId)) {
    await Promise.all(busyFor(postId).map((session) => session.whenIdle()));
  }
}

export function createMediaSession({
  postId,
  items,
  ports,
}: {
  postId: string;
  items: MediaItem[];
  ports: MediaPorts;
}) {
  let snapshot: MediaSnapshot = { items, jobs: [], uploading: false, error: null };
  const listeners = new Set<() => void>();
  const files = new Map<string, File>();
  let sync: MediaSync | null = null;
  // Bumped by a reload: a change from before it has nothing to undo after.
  let generation = 0;

  function update(patch: Partial<MediaSnapshot>) {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener();
  }

  // --- Idleness ---

  let uploadsRunning = 0;
  let writesPending = 0;
  let idleWaiters: (() => void)[] = [];
  const self = { postId, whenIdle };

  function checkIdle() {
    if (uploadsRunning > 0 || writesPending > 0) return;
    busySessions.delete(self);
    const waiters = idleWaiters;
    idleWaiters = [];
    for (const resolve of waiters) resolve();
  }

  // Resolves once no upload is running and every change made so far is
  // written, so what the server holds is complete: a reload then misses
  // nothing.
  function whenIdle(): Promise<void> {
    if (uploadsRunning === 0 && writesPending === 0) return Promise.resolve();
    return new Promise((resolve) => idleWaiters.push(resolve));
  }

  // --- The write queue ---

  // Every call that changes the post's media goes through here, one at a
  // time, in the order they were made. That also keeps two inserts from
  // racing on the server's MAX(position). The queue itself never rejects, so
  // one failure can't block what's behind it; the caller gets the error.
  let queue: Promise<unknown> = Promise.resolve();

  function write<T>(run: () => Promise<T>): Promise<T> {
    writesPending += 1;
    busySessions.add(self);
    const result = queue.then(run).finally(() => {
      writesPending -= 1;
      checkIdle();
    });
    queue = result.catch(() => {});
    return result;
  }

  // The server returns the existing attachment for something already in this
  // post, so an id already on screen is skipped.
  function withItem(item: MediaItem): MediaItem[] {
    return snapshot.items.some((other) => other.id === item.id)
      ? snapshot.items
      : [...snapshot.items, item];
  }

  // --- Uploads ---

  function updateJob(jobId: string, patch: Partial<UploadJob>) {
    update({
      jobs: snapshot.jobs.map((job) => (job.jobId === jobId ? { ...job, ...patch } : job)),
    });
  }

  // Resolves when the last picked file and every one before it is done,
  // added or failed.
  let lastTurn: Promise<unknown> = Promise.resolve();

  // Each file runs on its own: one failing (a rejected format, a flaky
  // network) never blocks the others, and never blocks publish. Hashing,
  // encoding and uploading run side by side, but a file is only added to the
  // post once `myTurn` comes, so a batch lands in the order it was picked,
  // not the order the uploads happened to finish.
  async function runJob(jobId: string, file: File, myTurn: Promise<unknown>) {
    uploadsRunning += 1;
    busySessions.add(self);
    updateJob(jobId, { status: "hashing", error: undefined });
    update({ uploading: true });

    try {
      // Of the raw file, before re-encoding: canvas JPEG encoding isn't
      // byte-identical across browsers (010-galleries/plan.md §2).
      const hash = await ports.hash(file);
      const existing = await ports.findByHash(hash);

      let item: MediaItem | null = null;
      if (existing) {
        // An identical file is already stored: attach that one instead of
        // uploading a duplicate. Null = it was deleted since the lookup, so
        // fall through and upload this one, still holding its turn.
        updateJob(jobId, { status: "saving" });
        await myTurn;
        item = await write(() => ports.attachExisting(postId, existing.id));
      }

      if (!item) {
        updateJob(jobId, { status: "encoding" });
        const { full, thumb } = await ports.encode(file);
        updateJob(jobId, { status: "uploading" });
        // The daily cleanup recognises uploads by these paths
        // (UPLOAD_PATH in lib/orphan-blobs.ts).
        const [fullUrl, thumbUrl] = await Promise.all([
          ports.upload(`${postId}/${jobId}.jpg`, full),
          ports.upload(`${postId}/${jobId}-thumb.jpg`, thumb),
        ]);
        updateJob(jobId, { status: "saving" });
        await myTurn;
        item = await write(() => ports.insertPhoto(postId, fullUrl, thumbUrl, hash));
      }

      files.delete(jobId);
      update({
        items: withItem(item),
        jobs: snapshot.jobs.filter((job) => job.jobId !== jobId),
      });
    } catch (error) {
      updateJob(jobId, {
        status: "error",
        error: ports.describeError(error, "Upload failed."),
      });
    } finally {
      uploadsRunning -= 1;
      if (uploadsRunning === 0) update({ uploading: false });
      checkIdle();
    }
  }

  function addFiles(picked: File[]) {
    const added = picked.map((file) => ({ file, jobId: crypto.randomUUID() }));
    update({
      jobs: [
        ...snapshot.jobs,
        ...added.map(({ file, jobId }): UploadJob => ({
          jobId,
          fileName: file.name,
          status: "hashing",
        })),
      ],
    });
    for (const { file, jobId } of added) {
      files.set(jobId, file);
      const myTurn = lastTurn;
      // The turn ends however the job does. Resolved from inside, not
      // derived from the job's own promise: that would mark a rethrown
      // sign-in redirect as handled, and it has to reach Next.
      let endTurn!: () => void;
      const mine = new Promise<void>((resolve) => {
        endTurn = resolve;
      });
      lastTurn = myTurn.then(() => mine);
      void (async () => {
        try {
          await runJob(jobId, file, myTurn);
        } finally {
          endTurn();
        }
      })();
    }
  }

  // Out of turn: the files picked after it didn't wait for it to be fixed.
  function retry(jobId: string) {
    const file = files.get(jobId);
    if (!file || snapshot.jobs.find((job) => job.jobId === jobId)?.status !== "error") return;
    void runJob(jobId, file, Promise.resolve());
  }

  // --- Links and photos from other posts ---

  // One box for both kinds of link (016-external-images/plan.md §4). The
  // checks here are only for a quick answer; the server decides. Returns the
  // message to show, or null once added.
  async function addLink(pasted: string): Promise<string | null> {
    // A share message ("look! https://youtu.be/…") works as well as a bare
    // link: only the first link in it is used.
    const url = firstLink(pasted) ?? pasted.trim();
    const isYouTube = parseYouTubeId(url) !== null;
    if (!isYouTube && !looksLikeHttpUrl(url)) {
      return "That doesn't look like a YouTube or image link.";
    }
    try {
      const result = await write(async () =>
        isYouTube
          ? { ok: true as const, item: await ports.attachVideo(postId, url) }
          : ports.attachOutsideImage(postId, url),
      );
      if (!result.ok) return result.error;
      update({ items: withItem(result.item) });
      return null;
    } catch (error) {
      return ports.describeError(
        error,
        isYouTube ? "Couldn't add that video." : "Couldn't add that image.",
      );
    }
  }

  async function attachExisting(photoId: string): Promise<void> {
    const item = await write(() => ports.attachExisting(postId, photoId));
    if (!item) throw new Error("That photo was deleted and can't be added.");
    update({ items: withItem(item) });
  }

  // --- Reordering and removing ---

  // Shows `next` at once, then writes it. If that fails, only `changed` goes
  // back to where it was, against whatever is on screen by then.
  async function changeOrder(
    changed: MediaItem,
    next: MediaItem[],
    commit: () => Promise<MediaOrderChange | null>,
    failed: string,
  ) {
    const before = idsOf(snapshot.items);
    const startedIn = generation;
    update({ items: next, error: null });
    sync?.remapLocal(before, idsOf(next));

    await write(async () => {
      try {
        // Whichever edit session is connected when this runs: a reload may
        // have replaced the one it was made in.
        await (sync ? sync.commitMediaChange(before, commit) : commit());
      } catch (error) {
        const message = ports.describeError(error, failed);
        // A reload since then shows what the server has, without this change.
        if (generation !== startedIn) {
          update({ error: message });
          return;
        }
        // For a removal this puts the numbers of the links after it back.
        // The removed photo's own links were already turned into plain text
        // locally and stay that way: the stored body is untouched, and the
        // next save writes the local text.
        const current = idsOf(snapshot.items);
        const restored = putBack(snapshot.items, changed, before);
        update({ items: restored, error: message });
        sync?.remapLocal(current, idsOf(restored));
      }
    });
  }

  // Drops `id` where `overId` is.
  function move(id: string, overId: string) {
    const item = snapshot.items.find((other) => other.id === id);
    const to = snapshot.items.findIndex((other) => other.id === overId);
    if (!item || to === -1 || id === overId) return;
    const next = snapshot.items.filter((other) => other.id !== id);
    next.splice(to, 0, item);
    void changeOrder(item, next, () => ports.reorder(postId, idsOf(next)), "Reorder failed.");
  }

  function remove(id: string) {
    const item = snapshot.items.find((other) => other.id === id);
    if (!item) return;
    void changeOrder(
      item,
      snapshot.items.filter((other) => other.id !== id),
      () => ports.remove(postId, id),
      "Delete failed.",
    );
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    addFiles,
    retry,
    addLink,
    attachExisting,
    move,
    remove,
    // Adopts the list a reload brought. Uploads, running or failed, stay.
    replaceItems(reloaded: MediaItem[]) {
      if (reloaded === snapshot.items) return;
      generation += 1;
      update({ items: reloaded, error: null });
    },
    connect(current: MediaSync) {
      sync = current;
    },
    whenIdle,
  };
}

function looksLikeHttpUrl(input: string): boolean {
  try {
    const { protocol } = new URL(input);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}
