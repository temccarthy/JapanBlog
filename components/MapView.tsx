"use client";

import { useEffect, useRef } from "react";
import {
  Map as MapLibreMapCtor,
  Marker,
  NavigationControl,
  Popup,
  type Map as MapLibreMap,
  type Marker as MapLibreMarker,
  type Popup as MapLibrePopup,
} from "maplibre-gl";
import Supercluster from "supercluster";
import type { BBox } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
import "@/lib/maplibre-worker-config";

// maplibre-gl is imported statically (not via a runtime `await
// import("maplibre-gl")`) so Turbopack can properly bundle its worker
// script — a dynamic import broke that analysis, leaving vector tiles
// stuck loading forever with no error (see LocationPicker.tsx, where the
// same bug first showed up). maplibre-gl still touches `window` at
// module load, so this component is only ever loaded via
// `next/dynamic(..., { ssr: false })` at its import site
// (app/(authenticated)/map/MapViewClient.tsx) — never on the server.
//
// OpenFreeMap's hosted "liberty" style — same free, key-free stack as
// LocationPicker.tsx (008-post-locations/plan.md §2/§5).
const MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";
const DEFAULT_CENTER: [number, number] = [130.3, 32.9];
const DEFAULT_ZOOM = 6;
const SINGLE_PIN_ZOOM = 12;
const FIT_BOUNDS_PADDING = 56;
const CLUSTER_RADIUS = 60;

export interface MapPost {
  id: string;
  title: string;
  latitude: number;
  longitude: number;
}

interface PointProps {
  id: string;
  title: string;
}

// Feather-style "external link" glyph (box + outward arrow) — a static,
// hardcoded string, not derived from any user/DB data, so setting it via
// innerHTML carries no injection risk despite buildPopupContent otherwise
// sticking to textContent for anything post-supplied.
const EXTERNAL_LINK_ICON_SVG =
  '<svg class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>' +
  '<polyline points="15 3 21 3 21 9"/>' +
  '<line x1="10" y1="14" x2="21" y2="3"/>' +
  "</svg>";

// Takes every post at this exact map point, not just one — two or more
// posts sharing identical coordinates cluster forever (no amount of
// zooming pulls them apart, since supercluster can only ever separate
// points that don't sit on the same pixel), so a single pin's popup has
// to be able to list all of them rather than assume there's just one.
function buildPopupContent(posts: PointProps[], lat: number, lng: number): HTMLElement {
  const wrapper = document.createElement("div");
  wrapper.className = "flex flex-col gap-2 p-1 min-w-[10rem]";

  // The title itself is the link to the post (not a separate "Open post"
  // line below it) — the trailing icon is the visual affordance that it's
  // a link. textContent for the title itself (post titles are trusted,
  // author-only, but this avoids any HTML-injection surface regardless).
  for (const post of posts) {
    const postLink = document.createElement("a");
    postLink.href = `/posts/${encodeURIComponent(post.id)}`;
    postLink.className = "font-bold text-sm text-ink hover:text-brand-dark flex items-center gap-1";
    const titleText = document.createElement("span");
    titleText.textContent = post.title;
    postLink.appendChild(titleText);
    const icon = document.createElement("span");
    icon.className = "text-subtle shrink-0";
    icon.innerHTML = EXTERNAL_LINK_ICON_SVG;
    postLink.appendChild(icon);
    wrapper.appendChild(postLink);
  }

  const mapsLink = document.createElement("a");
  mapsLink.href = `https://www.google.com/maps?q=${lat},${lng}`;
  mapsLink.target = "_blank";
  mapsLink.rel = "noopener noreferrer";
  mapsLink.textContent = "Open in Google Maps";
  mapsLink.className = "text-sm font-semibold text-brand hover:underline";
  wrapper.appendChild(mapsLink);

  return wrapper;
}

export default function MapView({
  posts,
  openPostId,
}: {
  posts: MapPost[];
  // Deep-linked from a post's own page ("/map?post=ID") — opens straight
  // to that post's popup instead of the usual fit-all-pins view.
  openPostId?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<MapLibreMarker[]>([]);
  const popupRef = useRef<MapLibrePopup | null>(null);

  useEffect(() => {
    let cancelled = false;

    function init() {
      if (cancelled || !containerRef.current) return;

      const index = new Supercluster<PointProps>({
        radius: CLUSTER_RADIUS,
        maxZoom: 17,
      });
      index.load(
        posts.map((post) => ({
          type: "Feature",
          properties: { id: post.id, title: post.title },
          geometry: { type: "Point", coordinates: [post.longitude, post.latitude] },
        })),
      );

      const map = new MapLibreMapCtor({
        container: containerRef.current,
        style: MAP_STYLE,
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
      });
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");
      mapRef.current = map;

      function openPopupFor(points: PointProps[], lat: number, lng: number) {
        popupRef.current?.remove();
        // closeOnClick: false — the default (true) has the popup
        // self-close via the map's own click detection, which also fires
        // for this same click that's opening it (the marker sits inside
        // the map's container), closing it instantly.
        const popup = new Popup({ offset: 24, closeButton: true, closeOnClick: false })
          .setLngLat([lng, lat])
          .setDOMContent(buildPopupContent(points, lat, lng))
          .addTo(map);
        popupRef.current = popup;
      }

      function renderMarkers() {
        markersRef.current.forEach((marker) => marker.remove());
        markersRef.current = [];

        const bounds = map.getBounds();
        const bbox: BBox = [
          bounds.getWest(),
          bounds.getSouth(),
          bounds.getEast(),
          bounds.getNorth(),
        ];
        const zoom = Math.round(map.getZoom());
        const clusters = index.getClusters(bbox, zoom);

        for (const feature of clusters) {
          const [lng, lat] = feature.geometry.coordinates;

          if ("cluster" in feature.properties && feature.properties.cluster) {
            const { cluster_id: clusterId, point_count: pointCount } = feature.properties;
            // Uncapped: supercluster hands back maxZoom+1 when a cluster
            // still won't split by maxZoom — e.g. two posts sharing the
            // exact same coordinates, which no amount of zooming can ever
            // pull apart. That's the signal to list every post here
            // instead of trying (and failing) to zoom further.
            const rawExpansionZoom = index.getClusterExpansionZoom(clusterId);
            const staysClustered = rawExpansionZoom > 17;
            const el = document.createElement("button");
            el.type = "button";
            el.setAttribute(
              "aria-label",
              staysClustered
                ? `${pointCount} posts here — click to see all`
                : `${pointCount} posts here — click to zoom in`,
            );
            el.className =
              "flex items-center justify-center rounded-full bg-brand text-white font-bold text-sm shadow-md size-9 border-2 border-white cursor-pointer";
            el.textContent = String(pointCount);
            el.addEventListener("click", () => {
              map.easeTo({ center: [lng, lat], zoom: Math.min(rawExpansionZoom, 17) });
              if (staysClustered) {
                const leaves = index.getLeaves(clusterId, Infinity);
                openPopupFor(
                  leaves.map((leaf) => leaf.properties),
                  lat,
                  lng,
                );
              }
            });
            markersRef.current.push(
              new Marker({ element: el }).setLngLat([lng, lat]).addTo(map),
            );
          } else {
            const point = feature.properties as PointProps;
            const marker = new Marker({ color: "#dc2626" }).setLngLat([lng, lat]).addTo(map);
            marker.getElement().style.cursor = "pointer";
            marker.getElement().setAttribute("aria-label", point.title);
            marker.getElement().addEventListener("click", () => {
              // Never zooms OUT — clicking a pin the reader already
              // zoomed in past SINGLE_PIN_ZOOM should hold that framing,
              // not pull back out.
              map.easeTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), SINGLE_PIN_ZOOM) });
              openPopupFor([point], lat, lng);
            });
            markersRef.current.push(marker);
          }
        }
      }

      // Camera moves (setCenter/setZoom/fitBounds) and DOM-based Markers
      // don't depend on the style finishing loading (tiles/sprite/glyphs)
      // — only deliberately NOT gated behind the "load" event, which can
      // be slow or, on a degraded/blocked connection to the tile/sprite
      // host, may not fire at all even though the base map still paints.
      const openPost = openPostId ? posts.find((p) => p.id === openPostId) : undefined;
      if (openPost) {
        // Deep-linked from the post page — center tight on that one post
        // regardless of how many others exist, and open its popup
        // directly using its own known coordinates (skips the
        // cluster-vs-individual-pin question entirely; no need to wait
        // for supercluster to hand back a matching feature).
        map.setCenter([openPost.longitude, openPost.latitude]);
        map.setZoom(SINGLE_PIN_ZOOM);
      } else if (posts.length === 1) {
        map.setCenter([posts[0].longitude, posts[0].latitude]);
        map.setZoom(SINGLE_PIN_ZOOM);
      } else if (posts.length > 1) {
        const lngs = posts.map((p) => p.longitude);
        const lats = posts.map((p) => p.latitude);
        map.fitBounds(
          [
            [Math.min(...lngs), Math.min(...lats)],
            [Math.max(...lngs), Math.max(...lats)],
          ],
          { padding: FIT_BOUNDS_PADDING, maxZoom: 15, duration: 0 },
        );
      }
      renderMarkers();
      map.on("moveend", renderMarkers);
      if (openPost) {
        openPopupFor(
          [{ id: openPost.id, title: openPost.title }],
          openPost.latitude,
          openPost.longitude,
        );
      }
    }

    init();

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markersRef.current = [];
      popupRef.current = null;
    };
    // Mount-once — this page has no controls that change `posts` after
    // load, unlike LocationPicker's editable value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      className="h-[70vh] min-h-[24rem] w-full rounded-2xl border-2 border-line overflow-hidden"
    />
  );
}
