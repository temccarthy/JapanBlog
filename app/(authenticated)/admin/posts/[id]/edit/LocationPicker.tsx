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
import type { LocationValue, ParsedLocation } from "@/lib/location";

// Roughly rural Nagasaki — a reasonable default center for a post with no
// location yet, not meant to be precise.
const DEFAULT_CENTER: [number, number] = [130.3, 32.9];
const DEFAULT_ZOOM = 7;
const PIN_ZOOM = 13;
const SEARCH_DEBOUNCE_MS = 300;
// The selected pin glows in the site's indigo (--color-brand).
const SELECTED_GLOW = "color-mix(in srgb, var(--color-brand) 95%, transparent)";
const SELECTED_MARKER_FILTER = `drop-shadow(0 0 5px ${SELECTED_GLOW}) drop-shadow(0 0 2px ${SELECTED_GLOW})`;

// Lives in lib/location.ts (pure, shared with lib/edit-session.ts); re-exported
// so existing imports from here keep working.
export type { LocationValue };

interface SearchResult {
  display_name: string;
  // Short English label from /api/geocode (see lib/geocode-label.ts).
  label?: string;
  lat: string;
  lon: string;
}

function positionKey(locations: LocationValue[]) {
  return locations.map((l) => `${l.latitude},${l.longitude}`).join("|");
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
// Interaction model: exactly one location is "selected" at a time
// (highlighted on the map and in the list below). Clicking the map moves
// the selected location, or adds one there when nothing is selected; the
// "+ Add" button next to the search box adds one at the map's center and
// selects it so the very next click places it. Search results and
// saved-location picks set the selected location's position (or, with
// nothing selected, add a new one) the same way.
export default function LocationPicker({
  value,
  onChange,
  savedLocations,
}: {
  value: LocationValue[];
  onChange: (locations: LocationValue[]) => void;
  savedLocations: ParsedLocation[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  // One draggable red marker per location, index-aligned with `value`.
  const markersRef = useRef<MapLibreMarker[]>([]);
  // Tracks the last set of coordinates markersRef was built from, so the
  // sync effect below only tears down/recreates markers when a position
  // actually changed (an add/remove/reorder/drag) — not on every label
  // keystroke, which would otherwise flicker every pin on the map on each
  // character typed.
  const lastPositionKeyRef = useRef<string | null>(null);

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [mapLoadFailed, setMapLoadFailed] = useState(false);

  // Refs, not the render-scoped `value`/`onChange`/`selectedIndex`
  // directly — the map's click/dragend listeners are attached once, in
  // the mount effect below, so they'd otherwise close over the very
  // first render's values forever. Reading through a ref at call time
  // always sees the latest.
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const selectedIndexRef = useRef(selectedIndex);
  // savedLocations never actually changes after mount (it's fetched once,
  // server-side, per page load) — a ref here isn't for freshness, it's
  // just so the mount-once effect below can read it without adding it to
  // that effect's dep array (which would otherwise force it to run on
  // every render).
  const savedLocationsRef = useRef(savedLocations);
  useEffect(() => {
    valueRef.current = value;
    onChangeRef.current = onChange;
    selectedIndexRef.current = selectedIndex;
    savedLocationsRef.current = savedLocations;
  });

  // Guards a slow reverse-geocode response landing after the location it
  // was fetching for has moved again, or been removed — only the most
  // recently issued request is allowed to write a label, and only into
  // the entry it was fetched for, and only while that entry's label is
  // still blank.
  const reverseGeocodeTokenRef = useRef(0);

  const [searchInput, setSearchInput] = useState("");
  const [rawSearchResults, setRawSearchResults] = useState<SearchResult[]>([]);
  // Derived, not its own state to reset — a blank/whitespace search input
  // always means "no results to show," without a synchronous setState
  // call in the effect below just to clear stale results.
  const searchResults = searchInput.trim().length === 0 ? [] : rawSearchResults;
  const [searchOpen, setSearchOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function selectLocation(index: number) {
    setSelectedIndex(index);
  }

  // Reverse-geocodes `lat`/`lng` and writes the result into `index`'s
  // label — but only if that entry still has no label of its own by the
  // time the lookup returns, and is still sitting at these exact
  // coordinates (guards a fast move/remove racing a slow lookup).
  function fillLabelIfEmpty(index: number, lat: number, lng: number) {
    const token = ++reverseGeocodeTokenRef.current;
    void (async () => {
      try {
        const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
        if (!res.ok || token !== reverseGeocodeTokenRef.current) return;
        const data = await res.json();
        if (token !== reverseGeocodeTokenRef.current) return; // superseded
        const label =
          typeof data.label === "string" && data.label
            ? data.label
            : typeof data.display_name === "string"
              ? data.display_name
              : "";
        if (!label) return;
        const current = valueRef.current;
        const entry = current[index];
        if (
          !entry ||
          entry.latitude !== lat ||
          entry.longitude !== lng ||
          entry.label.trim() !== ""
        ) {
          return;
        }
        const updated = [...current];
        updated[index] = { ...entry, label };
        onChangeRef.current(updated);
      } catch {
        // Best-effort auto-fill only — the author can always type a
        // label by hand, so a failed reverse lookup isn't surfaced as
        // an error.
      }
    })();
  }

  // Moves an existing entry to a new point — used by both a map click on
  // the selected marker and a drag of any marker. Keeps the entry's
  // label untouched if it already has one (008's "keep an existing
  // label" rule, applied per-entry); auto-fills it otherwise, since an
  // empty label at this point means the entry was just added and has
  // never been placed anywhere meaningful yet.
  function moveLocationTo(index: number, lat: number, lng: number) {
    const current = valueRef.current;
    const entry = current[index];
    if (!entry) return;
    const updated = [...current];
    updated[index] = { ...entry, latitude: lat, longitude: lng };
    onChangeRef.current(updated);
    if (entry.label.trim().length === 0) {
      fillLabelIfEmpty(index, lat, lng);
    }
  }

  // A search result or saved-location pick is an explicit, named choice
  // — it sets the selected entry's position and label outright (no
  // "keep existing label" guard, unlike a plain move) if one is
  // selected, or appends and selects a brand new entry otherwise.
  function placeNamedPick(lat: number, lng: number, label: string) {
    const index = selectedIndexRef.current;
    const current = valueRef.current;
    if (index !== null && current[index]) {
      const updated = [...current];
      updated[index] = { ...updated[index], latitude: lat, longitude: lng, label };
      onChangeRef.current(updated);
      return;
    }
    const newIndex = current.length;
    onChangeRef.current([...current, { latitude: lat, longitude: lng, label }]);
    setSelectedIndex(newIndex);
  }

  // Appends a location at an exact point (a tap on the map with nothing
  // selected), selects it, and auto-fills its label from the point.
  function addLocationAt(lat: number, lng: number) {
    const newIndex = valueRef.current.length;
    onChangeRef.current([...valueRef.current, { latitude: lat, longitude: lng, label: "" }]);
    setSelectedIndex(newIndex);
    fillLabelIfEmpty(newIndex, lat, lng);
  }

  // Appends a brand new, unplaced-but-somewhere location at the map's
  // current center and selects it, so the very next map click (or a
  // search/saved-location pick) places it for real. Deliberately doesn't
  // auto-fill a label for this arbitrary starting point — moveLocationTo
  // fills it once the author actually places the pin somewhere.
  function handleAddLocation() {
    const center = mapRef.current?.getCenter();
    const latitude = center?.lat ?? DEFAULT_CENTER[1];
    const longitude = center?.lng ?? DEFAULT_CENTER[0];
    const newIndex = valueRef.current.length;
    onChangeRef.current([...valueRef.current, { latitude, longitude, label: "" }]);
    setSelectedIndex(newIndex);
  }

  function removeLocation(index: number) {
    onChangeRef.current(valueRef.current.filter((_, i) => i !== index));
    setSelectedIndex((prev) => {
      if (prev === null) return null;
      if (prev === index) return null;
      return prev > index ? prev - 1 : prev;
    });
  }

  function updateLabel(index: number, label: string) {
    const current = valueRef.current;
    if (!current[index]) return;
    const updated = [...current];
    updated[index] = { ...updated[index], label };
    onChangeRef.current(updated);
  }

  function moveLocation(index: number, direction: -1 | 1) {
    const current = valueRef.current;
    const target = index + direction;
    if (target < 0 || target >= current.length) return;
    const updated = [...current];
    [updated[index], updated[target]] = [updated[target], updated[index]];
    onChangeRef.current(updated);
    setSelectedIndex((prev) => {
      if (prev === index) return target;
      if (prev === target) return index;
      return prev;
    });
  }

  // Reuses a place already pinned exactly on some other post, instead of
  // making the author re-place the pin by hand.
  function pickSavedLocation(saved: ParsedLocation) {
    mapRef.current?.flyTo({ center: [saved.longitude, saved.latitude], zoom: PIN_ZOOM });
    placeNamedPick(saved.latitude, saved.longitude, saved.locationLabel);
  }

  function applySelectionStyle(index: number | null) {
    markersRef.current.forEach((marker, i) => {
      marker.getElement().style.filter = i === index ? SELECTED_MARKER_FILTER : "";
    });
  }

  function syncMarkers(map: MapLibreMap, locations: LocationValue[]) {
    for (const marker of markersRef.current) marker.remove();
    markersRef.current = locations.map((loc, index) => {
      const marker = new Marker({ element: createPinElement(), anchor: "bottom", draggable: true })
        .setLngLat([loc.longitude, loc.latitude])
        .addTo(map);
      marker.on("dragstart", () => selectLocation(index));
      marker.on("dragend", () => {
        const lngLat = marker.getLngLat();
        moveLocationTo(index, lngLat.lat, lngLat.lng);
      });
      marker.getElement().addEventListener("click", (e) => {
        e.stopPropagation();
        selectLocation(index);
      });
      return marker;
    });
    applySelectionStyle(selectedIndexRef.current);
  }

  useEffect(() => {
    let cancelled = false;

    function init() {
      if (cancelled || !containerRef.current) return;

      const initial = valueRef.current;
      const map = new MapLibreMapCtor({
        container: containerRef.current,
        style: MAP_STYLE,
        center: initial[0] ? [initial[0].longitude, initial[0].latitude] : DEFAULT_CENTER,
        zoom: initial[0] ? PIN_ZOOM : DEFAULT_ZOOM,
      });
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");
      mapRef.current = map;
      onMapLoadFailure(map, () => setMapLoadFailed(true));

      // A map click moves whichever location is selected; with nothing
      // selected it drops a new one right there (and selects it, so the
      // next click adjusts it).
      map.on("click", (e) => {
        const index = selectedIndexRef.current;
        if (index === null || !valueRef.current[index]) {
          addLocationAt(e.lngLat.lat, e.lngLat.lng);
          return;
        }
        moveLocationTo(index, e.lngLat.lat, e.lngLat.lng);
      });

      // An indigo, non-draggable pin per previously-used location — clicking
      // one is the same "reuse a previous location" action as the select
      // below, just directly on the map instead of via a place name.
      // These markers are children of containerRef's own DOM subtree, so
      // they're torn down for free with the rest of the map on unmount —
      // nothing extra to clean up in this effect's own cleanup below.
      for (const saved of savedLocationsRef.current) {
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
      syncMarkers(map, valueRef.current);
      lastPositionKeyRef.current = positionKey(valueRef.current);
    }

    init();

    return () => {
      cancelled = true;
      for (const marker of markersRef.current) marker.remove();
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // Intentionally mount-once — the map instance persists across
    // value/onChange/selection changes, kept in sync via the refs above
    // and the sync effects below instead.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuilds the red markers whenever the set of positions actually
  // changes (add/remove/reorder/drag) — not on a label-only edit, which
  // would otherwise flicker every pin on each keystroke.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const key = positionKey(value);
    if (key === lastPositionKeyRef.current) return;
    lastPositionKeyRef.current = key;
    syncMarkers(map, value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Re-highlights the selected marker whenever selection changes without
  // rebuilding any of them.
  useEffect(() => {
    applySelectionStyle(selectedIndex);
  }, [selectedIndex]);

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
    placeNamedPick(lat, lng, result.label || result.display_name);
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
          onChange={(e) => setSearchInput(e.target.value)}
          onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
          placeholder="Search for a place…"
          // text-base, not text-sm, below md — iOS Safari auto-zooms the
          // page when focusing an input under 16px (same reasoning as
          // EditPostForm.tsx's body textarea).
          className="w-full rounded-xl border-2 border-line pl-9 pr-9 py-2.5 text-base md:text-sm outline-none focus:border-brand"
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
        {selectedIndex !== null
          ? "Tap the map to move the selected location, or drag its pin."
          : "Tap the map to add a location, or search for a place above."}
      </p>

      <span className="text-sm font-bold text-subtle">Locations</span>

      {value.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {value.map((loc, i) => (
            <li
              key={i}
              onClick={() => selectLocation(i)}
              className={cn(
                "flex items-center gap-2 rounded-xl border-2 px-2 py-2 cursor-pointer transition-colors",
                i === selectedIndex
                  ? "border-brand bg-brand-tint/40"
                  : "border-line hover:bg-hover",
              )}
            >
              <input
                type="text"
                value={loc.label}
                onChange={(e) => updateLabel(i, e.target.value)}
                onFocus={() => selectLocation(i)}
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
                    moveLocation(i, -1);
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
                    moveLocation(i, 1);
                  }}
                  disabled={i === value.length - 1}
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
                  removeLocation(i);
                }}
                className="shrink-0 text-sm font-bold text-danger hover:underline"
              >
                Remove
              </button>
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
