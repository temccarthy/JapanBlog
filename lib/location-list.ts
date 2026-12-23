// The editor's list of locations, the selected one, and which name lookups
// still apply, as a pure reducer (024-architecture-deepening-2/plan.md
// Part D). No React, no map: LocationPicker draws it and sends events, and
// lib/edit-session.ts holds it with the rest of what's typed.

import type { ParsedLocation } from "@/lib/location";

export interface LocationEntry {
  // Stable for as long as the entry is on screen. From a counter, not
  // randomUUID(), so the server's render and the browser's agree.
  id: string;
  latitude: number;
  longitude: number;
  label: string;
  // What's stored for this entry, or null if it was never saved.
  saved: ParsedLocation | null;
}

export interface LocationList {
  entries: LocationEntry[];
  // At most one is selected: highlighted on the map and in the list, and
  // the one the next map tap or pick applies to.
  selectedId: string | null;
  nextId: number;
}

type Point = { latitude: number; longitude: number };

export type LocationEvent =
  // "+ Add": a new one at the map's center, selected, so the next tap or
  // pick places it for real.
  | ({ type: "added" } & Point)
  // A map tap: moves the selected one, or adds one there.
  | ({ type: "placedAt" } & Point)
  // A pin drag. Keeps the name.
  | ({ type: "moved"; id: string } & Point)
  // A search result or an earlier place: an explicit, named choice, so it
  // sets the selected one's name too, or adds one.
  | ({ type: "namedPick"; label: string } & Point)
  | { type: "labelTyped"; id: string; label: string }
  // A lookup came back for `id`, asked about at this point.
  | ({ type: "nameFound"; id: string; label: string } & Point)
  | { type: "removed"; id: string }
  | { type: "shifted"; id: string; direction: -1 | 1 }
  | { type: "selected"; id: string }
  // A save stored these. ids[i] was stored as locations[i].
  | { type: "saved"; ids: string[]; locations: ParsedLocation[] };

export function initLocationList(locations: ParsedLocation[]): LocationList {
  return {
    entries: locations.map((location, i) => ({
      id: String(i),
      latitude: location.latitude,
      longitude: location.longitude,
      label: location.locationLabel,
      saved: location,
    })),
    selectedId: null,
    nextId: locations.length,
  };
}

export function isUnnamed(entry: LocationEntry): boolean {
  return entry.label.trim() === "";
}

export function unnamedCount(list: LocationList): number {
  return list.entries.filter(isUnnamed).length;
}

export function selectedEntry(list: LocationList): LocationEntry | null {
  return list.entries.find((entry) => entry.id === list.selectedId) ?? null;
}

// What a save sends, in order. An unnamed location never stops the rest from
// saving: one that was saved before goes as it was last saved, old name and
// all, until it's renamed or removed, and one never saved is left out.
export function toSubmit(list: LocationList): (ParsedLocation & { id: string })[] {
  return list.entries.flatMap((entry) => {
    if (isUnnamed(entry)) return entry.saved ? [{ id: entry.id, ...entry.saved }] : [];
    return [
      {
        id: entry.id,
        latitude: entry.latitude,
        longitude: entry.longitude,
        locationLabel: entry.label.trim(),
      },
    ];
  });
}

function patch(
  list: LocationList,
  id: string,
  change: (entry: LocationEntry) => LocationEntry,
): LocationList {
  return {
    ...list,
    entries: list.entries.map((entry) => (entry.id === id ? change(entry) : entry)),
  };
}

function add(list: LocationList, { latitude, longitude }: Point, label: string): LocationList {
  const id = String(list.nextId);
  return {
    entries: [...list.entries, { id, latitude, longitude, label, saved: null }],
    selectedId: id,
    nextId: list.nextId + 1,
  };
}

export function locationListReducer(list: LocationList, event: LocationEvent): LocationList {
  switch (event.type) {
    case "added":
      return add(list, event, "");

    case "placedAt": {
      const selected = selectedEntry(list);
      if (!selected) return add(list, event, "");
      return locationListReducer(list, { ...event, type: "moved", id: selected.id });
    }

    case "moved": {
      const { latitude, longitude } = event;
      return patch(list, event.id, (entry) => ({ ...entry, latitude, longitude }));
    }

    case "namedPick": {
      const { latitude, longitude, label } = event;
      const selected = selectedEntry(list);
      if (!selected) return add(list, event, label);
      return patch(list, selected.id, (entry) => ({ ...entry, latitude, longitude, label }));
    }

    case "labelTyped":
      return patch(list, event.id, (entry) => ({ ...entry, label: event.label }));

    case "nameFound":
      // Lookups can come back late and in any order. This one still applies
      // only if its entry is where it was asked about and has no name yet:
      // a name the author typed is never overwritten.
      return patch(list, event.id, (entry) =>
        entry.latitude === event.latitude &&
        entry.longitude === event.longitude &&
        isUnnamed(entry)
          ? { ...entry, label: event.label }
          : entry,
      );

    case "removed":
      return {
        ...list,
        entries: list.entries.filter((entry) => entry.id !== event.id),
        selectedId: list.selectedId === event.id ? null : list.selectedId,
      };

    case "shifted": {
      const from = list.entries.findIndex((entry) => entry.id === event.id);
      const to = from + event.direction;
      if (from === -1 || to < 0 || to >= list.entries.length) return list;
      const entries = [...list.entries];
      [entries[from], entries[to]] = [entries[to], entries[from]];
      return { ...list, entries };
    }

    case "selected":
      return list.selectedId === event.id ? list : { ...list, selectedId: event.id };

    case "saved": {
      const stored = new Map(event.ids.map((id, i) => [id, event.locations[i]]));
      return {
        ...list,
        entries: list.entries.map((entry) => ({
          ...entry,
          saved: stored.get(entry.id) ?? entry.saved,
        })),
      };
    }
  }
}
