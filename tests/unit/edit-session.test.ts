import { describe, expect, it } from "vitest";
import {
  editSessionReducer,
  hasUnsavedLocations,
  initEditSession,
  isConflicted,
  isDirty,
  type EditSessionEvent,
  type EditSessionState,
} from "@/lib/edit-session";
import type { MediaOrderChange } from "@/lib/media";

const pin = { latitude: 32.9, longitude: 130.3, locationLabel: "Shimabara" };

function start(over: Partial<Parameters<typeof initEditSession>[0]> = {}) {
  return initEditSession({
    title: "Hello",
    body: "Body",
    locations: [pin],
    revision: 3,
    ...over,
  });
}

function run(state: EditSessionState, ...events: EditSessionEvent[]) {
  return events.reduce(editSessionReducer, state);
}

function change(over: Partial<MediaOrderChange> = {}): MediaOrderChange {
  return {
    previousOrder: ["a", "b"],
    order: ["b", "a"],
    body: "stored",
    revision: 4,
    basedOn: 3,
    ...over,
  };
}

const removePin: EditSessionEvent = { type: "location", event: { type: "removed", id: "0" } };
const movePin: EditSessionEvent = {
  type: "location",
  event: { type: "namedPick", latitude: 33, longitude: 131, label: "Nagasaki" },
};
const selectPin: EditSessionEvent = { type: "location", event: { type: "selected", id: "0" } };

describe("dirty", () => {
  it("starts clean and follows typing", () => {
    const s = start();
    expect(isDirty(s)).toBe(false);
    expect(isDirty(run(s, { type: "titleTyped", value: "Hello!" }))).toBe(true);
    expect(isDirty(run(s, { type: "bodyTyped", value: "Body 2" }))).toBe(true);
  });

  it("ignores whitespace around the title", () => {
    expect(isDirty(run(start(), { type: "titleTyped", value: "  Hello  " }))).toBe(false);
  });

  it("does not count a location change as dirty", () => {
    const s = run(start(), removePin);
    expect(isDirty(s)).toBe(false);
    expect(hasUnsavedLocations(s)).toBe(true);
  });
});

describe("saveSettled", () => {
  it("advances title, body, revision and locations on success", () => {
    const moved = { latitude: 33, longitude: 131, locationLabel: "Nagasaki" };
    const s = run(
      start(),
      { type: "titleTyped", value: " New " },
      { type: "bodyTyped", value: "a\r\nb" },
      selectPin,
      movePin,
      {
        type: "saveSettled",
        result: {
          savedTitle: "New",
          savedBody: "a\r\nb",
          savedRevision: 4,
          savedLocations: [moved],
          savedLocationIds: ["0"],
        },
      },
    );
    expect(s.baseline).toEqual({
      title: "New",
      body: "a\nb",
      revision: 4,
      locations: [moved],
    });
    expect(hasUnsavedLocations(s)).toBe(false);
  });

  it("marks which locations were stored, even when one was typed over since", () => {
    const s = run(
      start(),
      { type: "location", event: { type: "labelTyped", id: "0", label: "" } },
      {
        type: "saveSettled",
        result: {
          savedTitle: "Hello",
          savedBody: "Body",
          savedRevision: 4,
          savedLocations: [{ ...pin, locationLabel: "Shimabara port" }],
          savedLocationIds: ["0"],
        },
      },
    );
    const [entry] = s.current.locations.entries;
    expect(entry.label).toBe("");
    expect(entry.saved?.locationLabel).toBe("Shimabara port");
    // Still on screen without its name, so another device's version asks
    // instead of replacing it.
    expect(hasUnsavedLocations(s)).toBe(true);
  });

  it("keeps the baseline when the save failed", () => {
    const s = run(start(), { type: "saveSettled", result: { error: "Title required" } });
    expect(s.baseline).toEqual(start().baseline);
  });

  it("sets a refused conflict with its message", () => {
    const s = run(start(), {
      type: "saveSettled",
      result: { conflict: true, error: "Changed elsewhere" },
    });
    expect(isConflicted(s)).toBe(true);
    expect(s.conflict).toEqual({ kind: "refused", message: "Changed elsewhere" });
  });
});

describe("a save that got no reply", () => {
  const unreachable: EditSessionEvent = { type: "saveSettled", result: { unreachable: true } };
  const typed = run(start(), { type: "bodyTyped", value: "Written at sea" });

  it("leaves the text unsaved, so it is tried again", () => {
    const s = run(typed, unreachable);
    expect(s.unsent).toBe(true);
    expect(isDirty(s)).toBe(true);
    expect(isConflicted(s)).toBe(false);
    expect(s.baseline).toEqual(start().baseline);
  });

  it("is over once a save gets through", () => {
    const s = run(typed, unreachable, {
      type: "saveSettled",
      result: { savedTitle: "Hello", savedBody: "Written at sea", savedRevision: 4 },
    });
    expect(s.unsent).toBe(false);
    expect(isDirty(s)).toBe(false);
  });

  it("keeps what did get through when only the newer text failed", () => {
    const s = run(typed, unreachable, { type: "bodyTyped", value: "Landed" }, {
      type: "saveSettled",
      result: {
        savedTitle: "Hello",
        savedBody: "Written at sea",
        savedRevision: 4,
        unreachable: true,
      },
    });
    expect(s.baseline.revision).toBe(4);
    expect(s.unsent).toBe(true);
    expect(isDirty(s)).toBe(true);
  });

  it("does not take its own stored save for another device's", () => {
    const s = run(typed, unreachable);
    expect(run(s, { type: "freshnessChecked", latest: 4, pending: false })).toEqual(s);
  });

  it("knows a page that can never save again", () => {
    const s = run(typed, { type: "saveSettled", result: { outOfDate: true } });
    expect(s.outOfDate).toBe(true);
    expect(isDirty(s)).toBe(true);
  });
});

describe("freshnessChecked", () => {
  const check = (s: EditSessionState, latest: number, pending = false) =>
    run(s, { type: "freshnessChecked", latest, pending });

  it("does nothing when the server is not ahead", () => {
    expect(check(start(), 3)).toEqual(start());
    expect(check(start(), 2)).toEqual(start());
  });

  it("reloads when newer and clean", () => {
    expect(check(start(), 5).reloadTo).toBe(5);
  });

  it("conflicts when newer and dirty", () => {
    const s = check(run(start(), { type: "bodyTyped", value: "x" }), 5);
    expect(s.conflict).toEqual({ kind: "newer" });
    expect(s.reloadTo).toBeNull();
  });

  it("conflicts when newer with an unsaved location", () => {
    const s = check(run(start(), removePin), 5);
    expect(s.conflict).toEqual({ kind: "newer" });
  });

  it("conflicts when newer with an unnamed location on screen", () => {
    const added: EditSessionEvent = {
      type: "location",
      event: { type: "added", latitude: 1, longitude: 2 },
    };
    expect(check(run(start(), added), 5).conflict).toEqual({ kind: "newer" });
  });

  it("reloads when newer after a saved location change", () => {
    const moved = { latitude: 33, longitude: 131, locationLabel: "Nagasaki" };
    const s = run(
      start(),
      selectPin,
      movePin,
      { type: "saveSettled", result: { savedTitle: "Hello", savedBody: "Body", savedRevision: 4, savedLocations: [moved], savedLocationIds: ["0"] } },
    );
    const after = check(s, 6);
    expect(after.reloadTo).toBe(6);
    expect(after.conflict).toBeNull();
  });

  it("is ignored while a save is pending or a media change is in flight", () => {
    expect(check(start(), 5, true)).toEqual(start());
    const busy = run(start(), { type: "mediaOpStarted" });
    expect(check(busy, 5)).toEqual(busy);
  });

  it("reloadStarted clears reloadTo", () => {
    expect(run(check(start(), 5), { type: "reloadStarted" }).reloadTo).toBeNull();
  });

  it("keeps a refused conflict's message", () => {
    const refused = run(
      start(),
      { type: "bodyTyped", value: "x" },
      { type: "saveSettled", result: { conflict: true, error: "nope" } },
    );
    expect(check(refused, 9).conflict).toEqual({ kind: "refused", message: "nope" });
  });
});

describe("media operations", () => {
  const begin = (s = start()) => run(s, { type: "mediaOpStarted" });

  it("adopts the stored body and revision when based on this baseline", () => {
    const s = run(begin(), { type: "mediaOpSettled", assumedOld: ["a", "b"], change: change() });
    expect(s.baseline.body).toBe("stored");
    expect(s.baseline.revision).toBe(4);
    expect(s.mediaOps).toBe(0);
    expect(s.conflict).toBeNull();
  });

  it("adopts when uploads only appended to the stored order", () => {
    const s = run(begin(), {
      type: "mediaOpSettled",
      assumedOld: ["a", "b"],
      change: change({ previousOrder: ["a", "b", "c"] }),
    });
    expect(s.baseline.revision).toBe(4);
  });

  it("conflicts when basedOn differs", () => {
    const s = run(begin(), {
      type: "mediaOpSettled",
      assumedOld: ["a", "b"],
      change: change({ basedOn: 2 }),
    });
    expect(s.conflict).toEqual({ kind: "newer" });
    expect(s.baseline.revision).toBe(3);
    expect(s.mediaOps).toBe(0);
  });

  it("conflicts when the stored order differs", () => {
    const s = run(begin(), {
      type: "mediaOpSettled",
      assumedOld: ["a", "b"],
      change: change({ previousOrder: ["b", "a"] }),
    });
    expect(s.conflict).toEqual({ kind: "newer" });
  });

  it("does nothing for a null change besides counting back", () => {
    const s = run(begin(), { type: "mediaOpSettled", assumedOld: ["a"], change: null });
    expect(s).toEqual(start());
  });

  it("counts failures back to zero", () => {
    const s = run(begin(begin()), { type: "mediaOpFailed" }, { type: "mediaOpFailed" });
    expect(s.mediaOps).toBe(0);
    expect(run(s, { type: "mediaOpFailed" }).mediaOps).toBe(0);
  });
});

describe("photo links", () => {
  it("renumbers the typed body locally and clears undo only if it changed", () => {
    const withLink = run(
      start({ body: "see [x](photo:1)" }),
      { type: "photoLinkInserted", value: "see [x](photo:1) [y](photo:2)", undo: { value: "see [x](photo:1)", cursor: 3 } },
    );
    const same = run(withLink, { type: "mediaRemappedLocally", oldIds: ["a"], newIds: ["a"] });
    expect(same.undo).not.toBeNull();
    const moved = run(withLink, {
      type: "mediaRemappedLocally",
      oldIds: ["a", "b"],
      newIds: ["b", "a"],
    });
    expect(moved.current.body).toBe("see [x](photo:2) [y](photo:1)");
    expect(moved.undo).toBeNull();
  });

  it("undo restores the body; typing retires the undo", () => {
    const inserted = run(start(), {
      type: "photoLinkInserted",
      value: "Body [photo](photo:1)",
      undo: { value: "Body", cursor: 4 },
    });
    expect(inserted.current.body).toBe("Body [photo](photo:1)");
    expect(run(inserted, { type: "photoLinkUndone" }).current.body).toBe("Body");
    expect(run(inserted, { type: "bodyTyped", value: "Body x" }).undo).toBeNull();
  });
});

describe("restoring writing kept on the device", () => {
  it("puts it back as unsaved text", () => {
    const s = run(start(), { type: "draftRestored", title: "Kept", body: "one\r\ntwo" });
    expect(s.current.title).toBe("Kept");
    expect(s.current.body).toBe("one\ntwo");
    expect(isDirty(s)).toBe(true);
  });
});
