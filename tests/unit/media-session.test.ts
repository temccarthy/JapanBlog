import { describe, expect, it } from "vitest";
import {
  createMediaSession,
  isPostBusy,
  whenPostIdle,
  type MediaPorts,
  type MediaSync,
} from "@/lib/media-session";
import type { MediaItem, MediaOrderChange } from "@/lib/media";

function photo(name: string): MediaItem {
  return {
    type: "photo",
    id: `at-${name}`,
    photoId: name,
    blobUrl: `https://blob.test/${name}.jpg`,
    thumbUrl: null,
    external: false,
    sourceUrl: null,
    position: 0,
  };
}

const file = (name: string) => new File([name], name);

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
}
function deferred<T = void>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// Long enough for every already-settled promise to run its course.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// An in-memory server. A file's name is its hash and its photo id. `hold`
// makes the upload of a file, or a write, wait until released or failed.
function setup(items: MediaItem[] = [], over: Partial<MediaPorts> = {}) {
  const writes: string[] = [];
  const uploads: string[] = [];
  const stored = new Set<string>();
  const held = new Map<string, Deferred<void>>();
  const hold = (key: string) => {
    const gate = deferred();
    held.set(key, gate);
    return gate;
  };
  const gate = async (key: string) => {
    const waiting = held.get(key);
    held.delete(key);
    await waiting?.promise;
  };
  const change = (): MediaOrderChange => ({
    previousOrder: [],
    order: [],
    body: "",
    revision: 1,
    basedOn: 1,
  });

  const ports: MediaPorts = {
    hash: async (f) => {
      await gate(`hash ${f.name}`);
      return f.name;
    },
    findByHash: async (hash) => (stored.has(hash) ? { id: hash } : null),
    encode: async (f) => ({ full: f, thumb: f }),
    upload: async (_path, blob) => {
      const { name } = blob as File;
      await gate(`upload ${name}`);
      uploads.push(name);
      return `https://blob.test/${name}`;
    },
    insertPhoto: async (_postId, _full, _thumb, hash) => {
      await gate(`insert ${hash}`);
      writes.push(`insert ${hash}`);
      return photo(hash);
    },
    attachExisting: async (_postId, photoId) => {
      await gate(`attach ${photoId}`);
      writes.push(`attach ${photoId}`);
      return photo(photoId);
    },
    attachVideo: async () => photo("video"),
    attachOutsideImage: async (_postId, url) => {
      writes.push(`image ${url}`);
      return { ok: true, item: photo("outside") };
    },
    reorder: async (_postId, ids) => {
      await gate("reorder");
      writes.push(`reorder ${ids.join()}`);
      return change();
    },
    remove: async (_postId, id) => {
      await gate("remove");
      writes.push(`remove ${id}`);
      return change();
    },
    describeError: (error, fallback) => (error instanceof Error ? error.message : fallback),
    ...over,
  };
  const session = createMediaSession({ postId: "post0001", items, ports });
  const names = () =>
    session.getSnapshot().items.map((item) => (item.type === "photo" ? item.photoId : item.id));
  return { session, names, writes, uploads, stored, hold };
}

// Records the link renumbering the editor is asked for.
function recordingSync() {
  const remaps: [string, string][] = [];
  const sync: MediaSync = {
    remapLocal: (oldIds, newIds) => void remaps.push([oldIds.join(), newIds.join()]),
    commitMediaChange: async (_assumedOld, run) => void (await run()),
  };
  return { sync, remaps };
}

describe("adding photos", () => {
  it("keeps the picked order when a later file finishes first", async () => {
    const { session, names, hold } = setup();
    const slow = hold("upload a");
    session.addFiles([file("a"), file("b"), file("c")]);
    await settle();
    expect(names()).toEqual([]);
    expect(session.getSnapshot().uploading).toBe(true);

    slow.resolve();
    await session.whenIdle();
    expect(names()).toEqual(["a", "b", "c"]);
    expect(session.getSnapshot().jobs).toEqual([]);
  });

  it("keeps the order across two picks", async () => {
    const { session, names, hold } = setup();
    const slow = hold("upload a");
    session.addFiles([file("a")]);
    session.addFiles([file("b")]);
    await settle();
    slow.resolve();
    await session.whenIdle();
    expect(names()).toEqual(["a", "b"]);
  });

  it("a failed file holds up nothing after it, and Retry then adds it", async () => {
    const { session, names, hold } = setup();
    hold("upload a").reject(new Error("Network down."));
    session.addFiles([file("a"), file("b")]);
    await session.whenIdle();
    expect(names()).toEqual(["b"]);
    const [job] = session.getSnapshot().jobs;
    expect(job).toMatchObject({ fileName: "a", status: "error", error: "Network down." });

    session.retry(job.jobId);
    await session.whenIdle();
    expect(names()).toEqual(["b", "a"]);
    expect(session.getSnapshot().jobs).toEqual([]);
  });

  it("a quick failure doesn't let later files past an earlier slow one", async () => {
    const { session, names, hold } = setup();
    const slow = hold("upload a");
    hold("hash b").reject(new Error("Unreadable."));
    session.addFiles([file("a"), file("b"), file("c")]);
    await settle();
    slow.resolve();
    await session.whenIdle();
    expect(names()).toEqual(["a", "c"]);
  });

  it("attaches a file that's already stored without uploading it", async () => {
    const { session, names, stored, uploads, writes } = setup();
    stored.add("a");
    session.addFiles([file("a")]);
    await session.whenIdle();
    expect(names()).toEqual(["a"]);
    expect(uploads).toEqual([]);
    expect(writes).toEqual(["attach a"]);
  });

  it("uploads one that was deleted in between, still in its place", async () => {
    const { session, names, stored, uploads } = setup([], { attachExisting: async () => null });
    stored.add("a");
    session.addFiles([file("a"), file("b")]);
    await session.whenIdle();
    expect(names()).toEqual(["a", "b"]);
    expect(uploads).toContain("a");
  });

  it("shows an item once, however it's added again", async () => {
    const { session, names, stored } = setup([photo("a"), photo("outside")]);
    stored.add("a");
    session.addFiles([file("a")]);
    await session.attachExisting("a");
    expect(await session.addLink("https://example.com/cat.jpg")).toBeNull();
    await session.whenIdle();
    expect(names()).toEqual(["a", "outside"]);
  });
});

describe("links", () => {
  it("uses the first link in a pasted message", async () => {
    const { session, writes } = setup();
    expect(await session.addLink("look! https://example.com/cat.jpg.")).toBeNull();
    expect(writes).toEqual(["image https://example.com/cat.jpg"]);
  });

  it("answers what isn't a link, and a refused one, with a message", async () => {
    const { session, names } = setup([], {
      attachOutsideImage: async () => ({ ok: false, error: "That isn't an image." }),
    });
    expect(await session.addLink("cat")).toBe("That doesn't look like a YouTube or image link.");
    expect(await session.addLink("https://example.com/")).toBe("That isn't an image.");
    expect(names()).toEqual([]);
  });

  it("lets a sign-in redirect through, and the queue carries on", async () => {
    const redirect = new Error("NEXT_REDIRECT");
    const { session, names } = setup([], {
      attachOutsideImage: async () => {
        throw redirect;
      },
      describeError: (error) => {
        throw error;
      },
    });
    await expect(session.addLink("https://example.com/cat.jpg")).rejects.toBe(redirect);
    await session.attachExisting("a");
    expect(names()).toEqual(["a"]);
  });

  it("a photo that's gone can't be picked from another post", async () => {
    const { session } = setup([], { attachExisting: async () => null });
    await expect(session.attachExisting("a")).rejects.toThrow(
      "That photo was deleted and can't be added.",
    );
  });
});

describe("reordering and removing", () => {
  const abc = () => [photo("a"), photo("b"), photo("c")];

  it("shows a move at once and writes two quick ones in order", async () => {
    const { session, names, writes, hold } = setup(abc());
    const first = hold("reorder");
    session.move("at-a", "at-c");
    expect(names()).toEqual(["b", "c", "a"]);
    session.move("at-c", "at-b");
    expect(names()).toEqual(["c", "b", "a"]);
    await settle();
    expect(writes).toEqual([]);
    first.resolve();
    await session.whenIdle();
    expect(writes).toEqual(["reorder at-b,at-c,at-a", "reorder at-c,at-b,at-a"]);
  });

  it("puts a failed move back, and the links with it", async () => {
    const { session, names, hold } = setup(abc());
    const { sync, remaps } = recordingSync();
    session.connect(sync);
    hold("reorder").reject(new Error("Offline."));
    session.move("at-a", "at-c");
    await session.whenIdle();
    expect(names()).toEqual(["a", "b", "c"]);
    expect(session.getSnapshot().error).toBe("Offline.");
    expect(remaps).toEqual([
      ["at-a,at-b,at-c", "at-b,at-c,at-a"],
      ["at-b,at-c,at-a", "at-a,at-b,at-c"],
    ]);
  });

  it("undoing a failed move keeps what was added and removed since", async () => {
    const { session, names, hold } = setup(abc());
    const failing = hold("reorder");
    session.move("at-a", "at-c");
    session.remove("at-b");
    session.addFiles([file("d")]);
    await settle();
    failing.reject(new Error("Offline."));
    await session.whenIdle();
    expect(names()).toEqual(["a", "c", "d"]);
  });

  it("puts a failed removal back where it was, and the links with it", async () => {
    const { session, names, hold } = setup(abc());
    const { sync, remaps } = recordingSync();
    session.connect(sync);
    const failing = hold("remove");
    session.remove("at-b");
    expect(names()).toEqual(["a", "c"]);
    session.addFiles([file("d")]);
    await settle();
    failing.reject(new Error("Offline."));
    await session.whenIdle();
    expect(names()).toEqual(["a", "b", "c", "d"]);
    expect(session.getSnapshot().error).toBe("Offline.");
    expect(remaps.at(-1)).toEqual(["at-a,at-c", "at-a,at-b,at-c"]);
  });

  it("clears the last error on the next change", async () => {
    const { session, hold } = setup(abc());
    hold("reorder").reject(new Error("Offline."));
    session.move("at-a", "at-c");
    await session.whenIdle();
    session.remove("at-a");
    expect(session.getSnapshot().error).toBeNull();
  });
});

describe("waiting and reloading", () => {
  it("is idle at once with nothing running", async () => {
    await expect(setup().session.whenIdle()).resolves.toBeUndefined();
  });

  it("whenIdle waits for every upload, not just the first", async () => {
    const { session, hold } = setup();
    const a = hold("upload a");
    const b = hold("upload b");
    session.addFiles([file("a"), file("b")]);
    let idle = false;
    const waiting = session.whenIdle().then(() => {
      idle = true;
    });
    a.resolve();
    await settle();
    expect(idle).toBe(false);
    b.resolve();
    await waiting;
    expect(session.getSnapshot().uploading).toBe(false);
  });

  it("a reload replaces the items and keeps the jobs", async () => {
    const { session, names, hold } = setup([photo("a")]);
    hold("upload b").reject(new Error("Network down."));
    const c = hold("upload c");
    session.addFiles([file("b"), file("c")]);
    await settle();

    session.replaceItems([photo("x"), photo("y")]);
    expect(names()).toEqual(["x", "y"]);
    expect(session.getSnapshot().jobs.map((job) => job.fileName)).toEqual(["b", "c"]);

    c.resolve();
    await session.whenIdle();
    expect(names()).toEqual(["x", "y", "c"]);
    session.retry(session.getSnapshot().jobs[0].jobId);
    await session.whenIdle();
    expect(names()).toEqual(["x", "y", "c", "b"]);
  });

  it("a change that fails after a reload leaves the reloaded list alone", async () => {
    const { session, names, hold } = setup([photo("a"), photo("b")]);
    const failing = hold("remove");
    session.remove("at-a");
    await settle();
    session.replaceItems([photo("b"), photo("x")]);
    failing.reject(new Error("Offline."));
    await session.whenIdle();
    expect(names()).toEqual(["b", "x"]);
  });

  it("gives the same snapshot until something changes, then tells listeners", () => {
    const { session } = setup([photo("a"), photo("b")]);
    let calls = 0;
    const stop = session.subscribe(() => calls++);
    const before = session.getSnapshot();
    expect(session.getSnapshot()).toBe(before);
    session.move("at-a", "at-b");
    expect(session.getSnapshot()).not.toBe(before);
    expect(calls).toBeGreaterThan(0);
    stop();
    const seen = calls;
    session.move("at-a", "at-b");
    expect(calls).toBe(seen);
  });

  it("a post is idle only once every session it has had is", async () => {
    const first = setup([]);
    const upload = first.hold("insert a");
    first.session.addFiles([file("a")]);
    await settle();
    // Left mid-upload, then opened again: the new session has nothing running.
    const second = setup([]);
    await second.session.whenIdle();

    let idle = false;
    const waiting = whenPostIdle("post0001").then(() => (idle = true));
    await settle();
    expect(idle).toBe(false);
    expect(isPostBusy("post0001")).toBe(true);
    expect(isPostBusy("other")).toBe(false);

    // Something started meanwhile is waited for too.
    const later = second.hold("insert b");
    second.session.addFiles([file("b")]);
    upload.reject(new Error("Offline."));
    await settle();
    expect(idle).toBe(false);
    later.reject(new Error("Offline."));
    await waiting;
    expect(isPostBusy("post0001")).toBe(false);
  });
});
