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
import { cn } from "@/lib/cn";
import { CloseIcon, SearchIcon } from "@/components/icons";
import type { ParsedLocation } from "@/lib/location";

// OpenFreeMap's hosted "liberty" style — free, unlimited, no signup/API
// key (008-post-locations/plan.md §2).
const MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";
// Roughly rural Nagasaki — a reasonable default center for a post with no
// location yet, not meant to be precise.
const DEFAULT_CENTER: [number, number] = [130.3, 32.9];
const DEFAULT_ZOOM = 7;
const PIN_ZOOM = 13;
const SEARCH_DEBOUNCE_MS = 300;

export interface LocationValue {
  latitude: number;
  longitude: number;
  label: string;
}

interface SearchResult {
  display_name: string;
  lat: string;
  lon: string;
}

// Imported statically (not via a runtime `await import("maplibre-gl")`)
// so Turbopack can statically analyze and bundle maplibre-gl's own
// worker script — a dynamic import broke that analysis, leaving vector
// tiles stuck in an endless "loading" state with no error (only the
// non-worker raster layer ever painted). maplibre-gl still touches
// `window` at module load, so this component is only ever loaded via
// `next/dynamic(..., { ssr: false })` at its import site
// (EditPostClient.tsx) — never on the server.
export default function LocationPicker({
  value,
  onChange,
  savedLocations,
}: {
  value: LocationValue | null;
  onChange: (location: LocationValue | null) => void;
  savedLocations: ParsedLocation[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markerRef = useRef<MapLibreMarker | null>(null);
  // Set inside the mount effect below so pickSearchResult (outside that
  // effect) can place a pin the same way a direct map click does, instead
  // of duplicating the marker/label logic.
  const placePinRef = useRef<
    ((lat: number, lng: number, presetLabel?: string) => void) | null
  >(null);

  // Refs, not the render-scoped `value`/`onChange` props directly — the
  // map's click/dragend listeners are attached once, in the mount effect
  // below, so they'd otherwise close over the very first render's props
  // forever. Reading through a ref at call time always sees the latest.
  // Synced via an effect (not assigned during render) per the
  // react-hooks/refs rule.
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  // savedLocations never actually changes after mount (it's fetched once,
  // server-side, per page load) — a ref here isn't for freshness, it's
  // just so the mount-once effect below can read it without adding it to
  // that effect's dep array (which would otherwise force it to run on
  // every render).
  const savedLocationsRef = useRef(savedLocations);
  useEffect(() => {
    valueRef.current = value;
    onChangeRef.current = onChange;
    savedLocationsRef.current = savedLocations;
  });

  // Guards a slow reverse-geocode response landing after a newer pin
  // placement (or the author already typing a different label by hand) —
  // only the most recently issued request is allowed to write the label.
  const reverseGeocodeTokenRef = useRef(0);

  const [searchInput, setSearchInput] = useState("");
  const [rawSearchResults, setRawSearchResults] = useState<SearchResult[]>([]);
  // Derived, not its own state to reset — a blank/whitespace search input
  // always means "no results to show," without a synchronous setState
  // call in the effect below just to clear stale results.
  const searchResults = searchInput.trim().length === 0 ? [] : rawSearchResults;
  const [searchOpen, setSearchOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;

    // presetLabel: when the pin's coordinates came from picking a search
    // result, that result's own display_name is used as the label
    // directly (skips a redundant reverse-geocode round trip — Nominatim
    // already told us the name when it matched the search). A direct map
    // click/drag has no such name, so it falls back to reverse geocoding
    // the exact clicked point instead.
    function placePin(lat: number, lng: number, presetLabel?: string) {
      const marker = markerRef.current;
      if (marker) {
        marker.setLngLat([lng, lat]);
      } else if (mapRef.current) {
        const newMarker = new Marker({ draggable: true, color: "#dc2626" })
          .setLngLat([lng, lat])
          .addTo(mapRef.current);
        newMarker.on("dragend", () => {
          const lngLat = newMarker.getLngLat();
          placePin(lngLat.lat, lngLat.lng);
        });
        markerRef.current = newMarker;
      }

      // A label — auto-filled or hand-typed — is only ever replaced by a
      // fresh lookup when there wasn't one already: moving an existing
      // pin to a new spot (or picking a new search result) keeps
      // whatever name is there, written or auto-filled, exactly as the
      // author left it. Auto-fill only kicks in again once the location
      // is removed entirely (back to null) and a new one is placed from
      // scratch.
      const hadExistingLabel = valueRef.current !== null;

      onChangeRef.current({
        latitude: lat,
        longitude: lng,
        label: valueRef.current?.label ?? "",
      });

      if (hadExistingLabel) return;

      if (presetLabel) {
        onChangeRef.current({ latitude: lat, longitude: lng, label: presetLabel });
        return;
      }

      const token = ++reverseGeocodeTokenRef.current;
      void (async () => {
        try {
          const res = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
          if (!res.ok || token !== reverseGeocodeTokenRef.current) return;
          const data = await res.json();
          if (token !== reverseGeocodeTokenRef.current) return; // superseded
          const label = typeof data.display_name === "string" ? data.display_name : "";
          if (label) {
            onChangeRef.current({ latitude: lat, longitude: lng, label });
          }
        } catch {
          // Best-effort auto-fill only — the author can always type a
          // label by hand, so a failed reverse lookup isn't surfaced as
          // an error.
        }
      })();
    }
    placePinRef.current = placePin;

    function init() {
      if (cancelled || !containerRef.current) return;

      const initial = valueRef.current;
      const map = new MapLibreMapCtor({
        container: containerRef.current,
        style: MAP_STYLE,
        center: initial ? [initial.longitude, initial.latitude] : DEFAULT_CENTER,
        zoom: initial ? PIN_ZOOM : DEFAULT_ZOOM,
      });
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");
      mapRef.current = map;

      // Hydrate an existing location directly (no reverse-geocode call) —
      // placePin would overwrite an author-customized label with whatever
      // Nominatim currently returns for that point, every time the editor
      // loads.
      if (initial) {
        const marker = new Marker({ draggable: true, color: "#dc2626" })
          .setLngLat([initial.longitude, initial.latitude])
          .addTo(map);
        marker.on("dragend", () => {
          const lngLat = marker.getLngLat();
          placePin(lngLat.lat, lngLat.lng);
        });
        markerRef.current = marker;
      }

      map.on("click", (e) => {
        placePin(e.lngLat.lat, e.lngLat.lng);
      });

      // A blue, non-draggable pin per previously-used location — clicking
      // one is the same "reuse a previous location" action as the select
      // below, just directly on the map instead of via a place name.
      // These markers are children of containerRef's own DOM subtree, so
      // they're torn down for free with the rest of the map on unmount —
      // nothing extra to clean up in this effect's own cleanup below.
      for (const saved of savedLocationsRef.current) {
        const savedMarker = new Marker({ draggable: false, color: "#2563eb" })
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
    }

    init();

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
      placePinRef.current = null;
    };
    // Intentionally mount-once — the map instance persists across
    // value/onChange changes, kept in sync via the refs above instead.
  }, []);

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
    // Places the pin directly at the result's coordinates, using its own
    // display_name as the label (subject to the same "keep an existing
    // label" rule placePin already applies to a direct map click).
    placePinRef.current?.(lat, lng, result.display_name);
    setSearchOpen(false);
    setSearchInput("");
  }

  // Reuses a place already pinned exactly on some other post, instead of
  // making the author re-place the pin by hand — same placePin path (and
  // "keep an existing label" rule) as picking a search result.
  function pickSavedLocation(saved: ParsedLocation) {
    mapRef.current?.flyTo({ center: [saved.longitude, saved.latitude], zoom: PIN_ZOOM });
    placePinRef.current?.(saved.latitude, saved.longitude, saved.locationLabel);
  }

  function removeLocation() {
    markerRef.current?.remove();
    markerRef.current = null;
    onChange(null);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-4 text-subtle" />
        <input
          type="text"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
          placeholder="Search for a place, or click the map…"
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
          <ul className="absolute z-10 mt-1 w-full rounded-xl border-2 border-line bg-white shadow-md max-h-56 overflow-y-auto">
            {searchResults.map((result, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => pickSearchResult(result)}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-hover"
                >
                  {result.display_name}
                </button>
              </li>
            ))}
          </ul>
        )}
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
            className="w-full rounded-xl border-2 border-line px-3 py-2.5 text-base md:text-sm outline-none focus:border-brand bg-white"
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

      <div
        ref={containerRef}
        className="h-52 md:h-80 w-full rounded-xl border-2 border-line overflow-hidden"
      />

      {value ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-bold text-subtle">Location name</span>
          <div className={cn("flex items-center gap-2")}>
            <input
              type="text"
              value={value.label}
              onChange={(e) => onChange({ ...value, label: e.target.value })}
              className="flex-1 rounded-xl border-2 border-line px-3 py-2 text-base md:text-sm outline-none focus:border-brand"
            />
            <button
              type="button"
              onClick={removeLocation}
              className="shrink-0 text-sm font-bold text-red-600 hover:underline"
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-subtle">
          Search for a place or click the map to attach a location to this post.
        </p>
      )}
    </div>
  );
}
