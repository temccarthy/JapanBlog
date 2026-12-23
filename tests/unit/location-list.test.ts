import { describe, expect, it } from "vitest";
import {
  initLocationList,
  locationListReducer,
  toSubmit,
  unnamedCount,
  type LocationEvent,
  type LocationList,
} from "@/lib/location-list";

const shimabara = { latitude: 32.7, longitude: 130.3, locationLabel: "Shimabara" };
const nagasaki = { latitude: 32.75, longitude: 129.88, locationLabel: "Nagasaki" };
const A = { latitude: 1, longitude: 2 };
const B = { latitude: 3, longitude: 4 };

function run(list: LocationList, ...events: LocationEvent[]) {
  return events.reduce(locationListReducer, list);
}
const labels = (list: LocationList) => list.entries.map((e) => e.label);
const selectedLabel = (list: LocationList) =>
  list.entries.find((e) => e.id === list.selectedId)?.label;
const idOf = (list: LocationList, label: string) =>
  list.entries.find((e) => e.label === label)!.id;

const empty = initLocationList([]);
const two = initLocationList([shimabara, nagasaki]);

describe("adding and placing", () => {
  it("starts with what's stored, nothing selected", () => {
    expect(labels(two)).toEqual(["Shimabara", "Nagasaki"]);
    expect(two.selectedId).toBeNull();
  });

  it("adds an unnamed location, selected, with an id of its own", () => {
    const s = run(two, { type: "added", ...A }, { type: "added", ...B });
    expect(s.entries).toHaveLength(4);
    expect(new Set(s.entries.map((e) => e.id)).size).toBe(4);
    expect(s.entries[3]).toMatchObject({ ...B, label: "", saved: null });
    expect(s.selectedId).toBe(s.entries[3].id);
  });

  it("a map tap adds one when nothing is selected, then moves that one", () => {
    const added = run(two, { type: "placedAt", ...A });
    expect(added.entries).toHaveLength(3);
    const moved = run(added, { type: "placedAt", ...B });
    expect(moved.entries).toHaveLength(3);
    expect(moved.entries[2]).toMatchObject(B);
  });

  it("a map tap keeps the moved location's name", () => {
    const s = run(two, { type: "selected", id: idOf(two, "Nagasaki") }, { type: "placedAt", ...A });
    expect(s.entries[1]).toMatchObject({ ...A, label: "Nagasaki" });
  });

  it("a drag moves the dragged one, selected or not", () => {
    const s = run(two, { type: "moved", id: idOf(two, "Shimabara"), ...B });
    expect(s.entries[0]).toMatchObject({ ...B, label: "Shimabara" });
  });

  it("a named pick renames the selected one, or adds one", () => {
    const pick = { type: "namedPick", ...A, label: "Unzen" } as const;
    expect(labels(run(two, pick))).toEqual(["Shimabara", "Nagasaki", "Unzen"]);
    const s = run(two, { type: "selected", id: idOf(two, "Shimabara") }, pick);
    expect(labels(s)).toEqual(["Unzen", "Nagasaki"]);
    expect(s.entries[0]).toMatchObject(A);
  });
});

describe("name lookups", () => {
  // Two placed quickly, each with its own lookup on the way.
  const placed = run(empty, { type: "added", ...A }, { type: "added", ...B });
  const [first, second] = placed.entries;
  const foundFirst = { type: "nameFound", id: first.id, ...A, label: "Obama" } as const;
  const foundSecond = { type: "nameFound", id: second.id, ...B, label: "Unzen" } as const;

  it("fills both names, whichever lookup finishes first", () => {
    expect(labels(run(placed, foundFirst, foundSecond))).toEqual(["Obama", "Unzen"]);
    expect(labels(run(placed, foundSecond, foundFirst))).toEqual(["Obama", "Unzen"]);
  });

  it("finds its entry after a reorder", () => {
    const s = run(placed, { type: "shifted", id: second.id, direction: -1 }, foundFirst);
    expect(labels(s)).toEqual(["", "Obama"]);
  });

  it("is dropped when the location has moved since", () => {
    const s = run(placed, { type: "moved", id: first.id, latitude: 9, longitude: 9 }, foundFirst);
    expect(labels(s)).toEqual(["", ""]);
  });

  it("is dropped when the location is gone", () => {
    const s = run(placed, { type: "removed", id: first.id }, foundFirst);
    expect(labels(s)).toEqual([""]);
  });

  it("never overwrites a typed name", () => {
    const s = run(placed, { type: "labelTyped", id: first.id, label: "Home" }, foundFirst);
    expect(labels(s)).toEqual(["Home", ""]);
  });
});

describe("reordering and removing", () => {
  it("moves one place, and not past either end", () => {
    const id = idOf(two, "Nagasaki");
    expect(labels(run(two, { type: "shifted", id, direction: -1 }))).toEqual([
      "Nagasaki",
      "Shimabara",
    ]);
    expect(run(two, { type: "shifted", id, direction: 1 })).toEqual(two);
  });

  it("keeps the same location selected through a reorder", () => {
    const id = idOf(two, "Nagasaki");
    const s = run(two, { type: "selected", id }, { type: "shifted", id, direction: -1 });
    expect(selectedLabel(s)).toBe("Nagasaki");
    const other = run(two, { type: "selected", id: idOf(two, "Shimabara") }, { type: "shifted", id, direction: -1 });
    expect(selectedLabel(other)).toBe("Shimabara");
  });

  it("removing the selected one selects nothing; removing another keeps it", () => {
    const id = idOf(two, "Nagasaki");
    const s = run(two, { type: "selected", id });
    expect(run(s, { type: "removed", id }).selectedId).toBeNull();
    expect(selectedLabel(run(s, { type: "removed", id: idOf(two, "Shimabara") }))).toBe("Nagasaki");
  });
});

describe("what a save sends", () => {
  it("sends named ones, trimmed, and leaves out an unnamed one never saved", () => {
    const s = run(
      two,
      { type: "added", ...A },
      { type: "labelTyped", id: idOf(two, "Shimabara"), label: " Shimabara port " },
    );
    expect(toSubmit(s)).toEqual([
      { id: idOf(two, "Shimabara"), ...shimabara, locationLabel: "Shimabara port" },
      { id: idOf(two, "Nagasaki"), ...nagasaki },
    ]);
    expect(unnamedCount(s)).toBe(1);
  });

  it("sends a saved one whose name was cleared as it was last saved", () => {
    const id = idOf(two, "Shimabara");
    const s = run(two, { type: "labelTyped", id, label: "  " }, { type: "moved", id, ...A });
    expect(toSubmit(s)[0]).toEqual({ id, ...shimabara });
    expect(unnamedCount(s)).toBe(1);
  });

  it("remembers what was saved, not what's been typed since", () => {
    const added = run(empty, { type: "namedPick", ...A, label: "Obama" });
    const id = added.entries[0].id;
    const s = run(
      added,
      { type: "labelTyped", id, label: "" },
      { type: "added", ...B },
      { type: "saved", ids: [id], locations: [{ ...A, locationLabel: "Obama" }] },
    );
    expect(labels(s)).toEqual(["", ""]);
    // The first is now a saved one with its name cleared; the second, added
    // after the save went out, was never saved.
    expect(toSubmit(s)).toEqual([{ id, ...A, locationLabel: "Obama" }]);
  });
});
