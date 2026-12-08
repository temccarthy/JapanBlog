"use client";

import { useEffect, useRef, useState } from "react";
import { Map as MapLibreMapCtor, Marker, type Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import "@/lib/maplibre-worker-config";
import { MAP_STYLE, onMapLoadFailure } from "@/lib/map-load-failure";
import { createPinElement } from "@/lib/map-pin";
import MapLoadError from "@/components/MapLoadError";

// Same free, key-free stack as LocationPicker/MapView (008-post-
// locations/plan.md §2/§5).
const SINGLE_PIN_ZOOM = 13;
const FIT_BOUNDS_PADDING = 24;

// A small, non-interactive preview under the post page's locations
// sidebar (011-multiple-post-locations) — centered on, and pinning,
// every one of this post's locations, so a reader gets a sense of place
// without leaving the article. `interactive: false` turns off every
// MapLibre gesture handler (drag/scroll-zoom/etc.) so it reads as a
// static image rather than trapping page scroll inside a small box; the
// whole thing is wrapped in a Link to the real map by the caller.
//
// Imported statically (not via a runtime `await import("maplibre-gl")`)
// for the same Turbopack-worker-bundling reason as LocationPicker.tsx —
// only ever loaded via `next/dynamic(..., { ssr: false })` at its import
// site (PostContent.tsx), never on the server.
export default function PostLocationMiniMap({
  locations,
}: {
  locations: { latitude: number; longitude: number }[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!containerRef.current || locations.length === 0) return;

    const map = new MapLibreMapCtor({
      container: containerRef.current,
      style: MAP_STYLE,
      center: [locations[0].longitude, locations[0].latitude],
      zoom: SINGLE_PIN_ZOOM,
      interactive: false,
      attributionControl: false,
    });
    mapRef.current = map;
    // No retry here: the mini map sits inside a link to the full map
    // and takes no pointer events, so it just says it's unavailable.
    onMapLoadFailure(map, () => setLoadFailed(true));

    for (const loc of locations) {
      new Marker({ element: createPinElement(), anchor: "bottom" }).setLngLat([loc.longitude, loc.latitude]).addTo(map);
    }

    if (locations.length > 1) {
      const lngs = locations.map((l) => l.longitude);
      const lats = locations.map((l) => l.latitude);
      map.fitBounds(
        [
          [Math.min(...lngs), Math.min(...lats)],
          [Math.max(...lngs), Math.max(...lats)],
        ],
        { padding: FIT_BOUNDS_PADDING, maxZoom: 15, duration: 0 },
      );
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // locations is fetched once server-side and never changes for the
    // life of this component — no need to re-init on identity churn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative">
      <div
        ref={containerRef}
        // clip-path, not just overflow-hidden — see MapView.tsx's copy of
        // this comment. 0.75rem matches rounded-xl.
        className="h-40 w-full rounded-xl border-2 border-line overflow-hidden pointer-events-none [clip-path:inset(0_round_0.75rem)]"
      />
      {loadFailed && <MapLoadError className="rounded-xl" />}
    </div>
  );
}
