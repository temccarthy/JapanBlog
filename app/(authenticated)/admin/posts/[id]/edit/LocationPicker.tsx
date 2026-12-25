"use client";

import { useEffect, useRef, useState } from "react";
import {
  Map as MapLibreMapCtor,
  Marker,
  NavigationControl,
  type Map as MapLibreMap,
  type Marker as MapLibreMarker,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "@/lib/maplibre-worker-config";
import { MAP_STYLE, onMapLoadFailure, retryMapLoad } from "@/lib/map-load-failure";
import { createPinElement } from "@/lib/map-pin";
import MapLoadError from "@/components/MapLoadError";
import { cn } from "@/lib/cn";
import Button from "@/components/Button";
import { CloseIcon, SearchIcon } from "@/components/icons";
import type { ParsedLocation } from "@/lib/location";
import {
  isUnnamed,
  locationListReducer,
  selectedEntry,
  type LocationEntry,
  type LocationEvent,
  type LocationList,
} from "@/lib/location-list";

// Roughly rural Nagasaki — a reasonable default center for a post with no
// location yet, not meant to be precise.
const DEFAULT_CENTER: [number, number] = [130.3, 32.9];
const DEFAULT_ZOOM = 7;
const PIN_ZOOM = 13;
const SEARCH_DEBOUNCE_MS = 300;
// The selected pin glows in the site's indigo (--color-brand).
const SELECTED_GLOW = "color-mix(in srgb, var(--color-brand) 95%, transparent)";
const SELECTED_MARKER_FILTER = `drop-shadow(0 0 5px ${SELECTED_GLOW}) drop-shadow(0 0 2px ${SELECTED_GLOW})`;

interface SearchResult {
  display_name: string;
  // Short English label from /api/geocode (see lib/geocode-label.ts).
  label?: string;
  lat: string;
  lon: string;
}

function positionKey(entries: LocationEntry[]) {
  return entries.map((e) => `${e.id}:${e.latitude},${e.longitude}`).join("|");
}

// Imported statically (not via a runtime `await import("maplibre-gl")`)
// so Turbopack can statically analyze and bundle maplibre-gl's own
// worker script — a dynamic import broke that analysis, leaving vector
// tiles stuck in an endless "loading" state with no error (only the
// non-worker raster layer ever painted). maplibre-gl still touches
// `window` at module load, so this component is only ever loaded via
// `next/dynamic(..., { ssr: false })` at its import site
// (EditPostClient.tsx) — never on the server.
//
// Draws the list and sends events; the rules (what a tap, drag, pick or late
// name lookup does to the list) are lib/location-list.ts.
//
// Interaction model: at most one location is "selected" at a time
// (highlighted on the map and in the list below). Clicking the map moves
// the selected location, or adds one there when nothing is selected; the
// "+ Add" button next to the search box adds one at the map's center and
// selects it so the very next click places it. Search results and
// saved-location picks set the selected location's position (or, with
// nothing selected, add a new one) the same way.
export default function LocationPicker({
  list,
  onEvent,
  savedLocations,
  offline,
}: {
  list: LocationList;
  onEvent: (event: LocationEvent) => void;
  savedLocations: ParsedLocation[];
  // No searching. Tapping the map still adds a place, named by hand.
  offline: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  // One draggable red marker per location, by entry id.
  const markersRef = useRef(new Map<string, MapLibreMarker>());
  // Tracks the last set of coordinates markersRef was built from, so the
  // sync effect below only tears down/recreates markers when a position
  // actually changed (an add/remove/reorder/drag) — not on every label
  // keystroke, which would otherwise flicker every pin on the map on each
  // character typed.
  const lastPositionKeyRef = useRef<string | null>(null);

  const { entries, selectedId } = list;
  const [mapLoadFailed, setMapLoadFailed] = useState(false);

  // The latest list, through a ref: the map's click and drag listeners are
  // attached once, in the mount effect below, so they'd otherwise see the
  // first render's list forever.
  const listRef = useRef(list);
  useEffect(() => {
    listRef.current = list;
  });

  // Returns the list as it is after the event, without waiting for a render.
  function send(event: LocationEvent): LocationList {
    listRef.current = locationListReducer(listRef.current, event);
    onEvent(event);
    return listRef.current;
  }

  const [searchInput, setSearchInput] = useState("");
  const [rawSearchResults, setRawSearchResults] = useState<SearchResult[]>([]);
  // Derived, not its own state to reset — a blank/whitespace search input
  // always means "no results to show," without a synchronous setState
  // call in the effect below just to clear stale results.
  const searchResults = searchInput.trim().length === 0 ? [] : rawSearchResults;
  const [searchOpen, setSearchOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function selectLocation(id: string) {
    send({ type: "selected", id });
  }

  // Looks up a name for a location that was just put somewhere without one.
  // Each lookup is on its own; whether its answer still applies when it comes
  // back is the list's decision (nameFound).
  async function lookUpName(entry: LocationEntry | null) {
    if (!entry || !isUnnamed(entry)) return;
    const { id, latitude, longitude } = entry;
    try {
      const res = await fetch(`/api/geocode?lat=${latitude}&lng=${longitude}`);
      if (!res.ok) return;
      const data = await res.json();
      const label = data.label || data.display_name;
      if (typeof label !== "string" || !label) return;
      send({ type: "nameFound", id, latitude, longitude, label });
    } catch {
      // Best-effort auto-fill only — the author can always type a name by
      // hand, so a failed lookup isn't surfaced as an error.
    }
  }

  // Deliberately doesn't look up a name for this arbitrary starting point:
  // that waits until the author actually places the pin somewhere.
  function handleAddLocation() {
    const center = mapRef.current?.getCenter();
    send({
      type: "added",
      latitude: center?.lat ?? DEFAULT_CENTER[1],
      longitude: center?.lng ?? DEFAULT_CENTER[0],
    });
  }

  // Reuses a place already pinned exactly on some other post, instead of
  // making the author re-place the pin by hand.
  function pickSavedLocation(saved: ParsedLocation) {
    mapRef.current?.flyTo({ center: [saved.longitude, saved.latitude], zoom: PIN_ZOOM });
    send({
      type: "namedPick",
      latitude: saved.latitude,
      longitude: saved.longitude,
      label: saved.locationLabel,
    });
  }

  function applySelectionStyle(id: string | null) {
    for (const [markerId, marker] of markersRef.current) {
      marker.getElement().style.filter = markerId === id ? SELECTED_MARKER_FILTER : "";
    }
  }

  function removeMarkers() {
    for (const marker of markersRef.current.values()) marker.remove();
    markersRef.current.clear();
  }

  function syncMarkers(map: MapLibreMap, { entries, selectedId }: LocationList) {
    removeMarkers();
    for (const { id, latitude, longitude } of entries) {
      const marker = new Marker({ element: createPinElement(), anchor: "bottom", draggable: true })
        .setLngLat([longitude, latitude])
        .addTo(map);
      marker.on("dragstart", () => selectLocation(id));
      marker.on("dragend", () => {
        const { lat, lng } = marker.getLngLat();
        const next = send({ type: "moved", id, latitude: lat, longitude: lng });
        void lookUpName(next.entries.find((entry) => entry.id === id) ?? null);
      });
      marker.getElement().addEventListener("click", (e) => {
        e.stopPropagation();
        selectLocation(id);
      });
      markersRef.current.set(id, marker);
    }
    applySelectionStyle(selectedId);
  }

  useEffect(() => {
    let cancelled = false;

    function init() {
      if (cancelled || !containerRef.current) return;

      const [first] = listRef.current.entries;
      const map = new MapLibreMapCtor({
        container: containerRef.current,
        style: MAP_STYLE,
        center: first ? [first.longitude, first.latitude] : DEFAULT_CENTER,
        zoom: first ? PIN_ZOOM : DEFAULT_ZOOM,
      });
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");
      mapRef.current = map;
      onMapLoadFailure(map, () => setMapLoadFailed(true));

      // A map click moves whichever location is selected; with nothing
      // selected it drops a new one right there (and selects it, so the
      // next click adjusts it).
      map.on("click", (e) => {
        const { lat, lng } = e.lngLat;
        const next = send({ type: "placedAt", latitude: lat, longitude: lng });
        void lookUpName(selectedEntry(next));
      });

      // An indigo, non-draggable pin per previously-used location — clicking
      // one is the same "reuse a previous location" action as the select
      // below, just directly on the map instead of via a place name.
      // These markers are children of containerRef's own DOM subtree, so
      // they're torn down for free with the rest of the map on unmount —
      // nothing extra to clean up in this effect's own cleanup below.
      for (const saved of savedLocations) {
        // The same teardrop as this post's own pins, in indigo. The colour
        // lands in an SVG fill attribute, where var() doesn't resolve, so
        // read the token's value instead.
        const brand = getComputedStyle(document.documentElement).getPropertyValue("--color-brand").trim();
        const savedMarker = new Marker({ element: createPinElement(brand), anchor: "bottom", draggable: false })
          .setLngLat([saved.longitude, saved.latitude])
          .addTo(map);
        const el = savedMarker.getElement();
        el.style.cursor = "pointer";
        el.title = saved.locationLabel;
        el.setAttribute("role", "button");
        el.setAttribute("aria-label", `Use location: ${saved.locationLabel}`);
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          pickSavedLocation(saved);
        });
      }

      // Sync effect (below) hasn't run yet for the initial value, so seed
      // the red markers here too, then let the sync effect take over for
      // every change after mount.
      syncMarkers(map, listRef.current);
      lastPositionKeyRef.current = positionKey(listRef.current.entries);
    }

    init();

    return () => {
      cancelled = true;
      removeMarkers();
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // Intentionally mount-once — the map instance persists across
    // list changes, kept in sync via listRef above and the sync effects
    // below instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuilds the red markers whenever the set of positions actually
  // changes (add/remove/reorder/drag) — not on a label-only edit, which
  // would otherwise flicker every pin on each keystroke.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const key = positionKey(list.entries);
    if (key === lastPositionKeyRef.current) return;
    lastPositionKeyRef.current = key;
    syncMarkers(map, list);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list]);

  // Re-highlights the selected marker whenever selection changes without
  // rebuilding any of them.
  useEffect(() => {
    applySelectionStyle(selectedId);
  }, [selectedId]);

  useEffect(() => {
    if (searchInput.trim().length === 0) {
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(searchInput)}`);
        if (!res.ok) return;
        const data = (await res.json()) as SearchResult[];
        setRawSearchResults(data);
        setSearchOpen(true);
      } catch {
        // Search is a convenience for narrowing the map view — a failed
        // lookup just leaves the result list empty, nothing to surface.
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchInput]);

  function pickSearchResult(result: SearchResult) {
    const lat = Number(result.lat);
    const lng = Number(result.lon);
    mapRef.current?.flyTo({ center: [lng, lat], zoom: PIN_ZOOM });
    send({
      type: "namedPick",
      latitude: lat,
      longitude: lng,
      label: result.label || result.display_name,
    });
    setSearchOpen(false);
    setSearchInput("");
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-2">
      <div className="relative flex-1 min-w-0">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-subtle" />
        <input
          type="text"
          value={searchInput}
          disabled={offline}
          onChange={(e) => setSearchInput(e.target.value)}
          onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
          placeholder={offline ? "No search offline" : "Search for a place…"}
          // text-base, not text-sm, below md — iOS Safari auto-zooms the
          // page when focusing an input under 16px (same reasoning as
          // EditPostForm.tsx's body textarea).
          className="w-full rounded-xl border-2 border-line pl-9 pr-9 py-2.5 text-base md:text-sm outline-none focus:border-brand disabled:opacity-50"
        />
        {searchInput && (
          <button
            type="button"
            onClick={() => setSearchInput("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle hover:text-ink"
            aria-label="Clear search"
          >
            <CloseIcon className="size-4" />
          </button>
        )}
        {searchOpen && searchResults.length > 0 && (
          <ul className="absolute z-10 mt-1 w-full rounded-xl border-2 border-line bg-surface shadow-md max-h-56 overflow-y-auto">
            {searchResults.map((result, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => pickSearchResult(result)}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-hover"
                >
                  {result.label || result.display_name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
        <Button type="button" variant="ghost" onClick={handleAddLocation} className="shrink-0">
          + Add
        </Button>
      </div>

      {savedLocations.length > 0 && (
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-subtle">
            Or reuse a previous location
          </span>
          <select
            value=""
            onChange={(e) => {
              const saved = savedLocations[Number(e.target.value)];
              if (saved) pickSavedLocation(saved);
            }}
            className="w-full rounded-xl border-2 border-line px-3 py-2.5 text-base md:text-sm outline-none focus:border-brand bg-surface"
          >
            <option value="" disabled>
              Choose a previous location…
            </option>
            {savedLocations.map((saved, i) => (
              <option key={i} value={i}>
                {saved.locationLabel}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="relative">
        <div
          ref={containerRef}
          // clip-path, not just overflow-hidden — see MapView.tsx's copy of
          // this comment. 0.75rem matches rounded-xl.
          className="h-52 md:h-80 w-full rounded-xl border-2 border-line overflow-hidden [clip-path:inset(0_round_0.75rem)]"
        />
        {mapLoadFailed && (
          <MapLoadError
            className="rounded-xl"
            onRetry={() => {
              setMapLoadFailed(false);
              if (mapRef.current) retryMapLoad(mapRef.current);
            }}
          />
        )}
      </div>
      <p className="text-xs text-subtle">
        {selectedId !== null
          ? "Tap the map to move the selected location, or drag its pin."
          : offline
            ? "Tap the map to add a location, then type its name."
            : "Tap the map to add a location, or search for a place above."}
      </p>

      <span className="text-sm font-bold text-subtle">Locations</span>

      {entries.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {entries.map((loc, i) => (
            <li
              key={loc.id}
              onClick={() => selectLocation(loc.id)}
              className={cn(
                "flex flex-wrap items-center gap-2 rounded-xl border-2 px-2 py-2 cursor-pointer transition-colors",
                loc.id === selectedId
                  ? "border-brand bg-brand-tint/40"
                  : "border-line hover:bg-hover",
              )}
            >
              <input
                type="text"
                value={loc.label}
                onChange={(e) =>
                  send({ type: "labelTyped", id: loc.id, label: e.target.value })
                }
                onFocus={() => selectLocation(loc.id)}
                placeholder="Location name"
                className="flex-1 min-w-0 rounded-lg border-2 border-line px-3 py-2 text-base md:text-sm outline-none focus:border-brand bg-surface"
              />
              {i === 0 && (
                <span
                  title="Shown on the post"
                  className="shrink-0 text-xs font-bold text-brand-dark bg-brand-tint rounded-full px-2 py-1"
                >
                  Primary
                </span>
              )}
              <div className="flex flex-col shrink-0">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    send({ type: "shifted", id: loc.id, direction: -1 });
                  }}
                  disabled={i === 0}
                  aria-label="Move location up"
                  className="text-sm font-bold text-subtle hover:text-ink disabled:opacity-30 disabled:hover:text-subtle px-1 leading-none"
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    send({ type: "shifted", id: loc.id, direction: 1 });
                  }}
                  disabled={i === entries.length - 1}
                  aria-label="Move location down"
                  className="text-sm font-bold text-subtle hover:text-ink disabled:opacity-30 disabled:hover:text-subtle px-1 leading-none"
                >
                  ↓
                </button>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  send({ type: "removed", id: loc.id });
                }}
                className="shrink-0 text-sm font-bold text-danger hover:underline"
              >
                Remove
              </button>
              {isUnnamed(loc) && (
                <p className="basis-full px-1 text-xs text-subtle">
                  Add a name to save this location.
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-subtle">
          No locations yet. Tap the map or search for a place to add one.
        </p>
      )}
    </div>
  );
}
