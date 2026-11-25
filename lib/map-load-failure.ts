import type { ErrorEvent, Map as MapLibreMap } from "maplibre-gl";

// OpenFreeMap's hosted "liberty" style: free, unlimited, no signup/API
// key (008-post-locations/plan.md §2). Shared by every map so a retry
// reloads exactly what the map first loaded.
export const MAP_STYLE = "https://tiles.openfreemap.org/styles/liberty";

// MapLibre's AJAXError (network failure or non-2xx response) carries the
// request's url and HTTP status. A network-level failure, like a CORS
// block or dropped connection, shows up as status 0.
function isNetworkError(error: unknown): error is Error & { url: string; status: number } {
  return (
    error instanceof Error &&
    typeof (error as { url?: unknown }).url === "string" &&
    typeof (error as { status?: unknown }).status === "number"
  );
}

// Calls onFail when the map can't fetch something it needs to draw the
// base map at all: the style, the tile source's TileJSON, sprites or
// glyphs. Errors tagged with a single `tile` are skipped. One missing tile
// is a small gap that MapLibre retries on the next pan, not a broken map.
//
// Attaching any "error" listener turns off MapLibre's own console.error
// fallback, so every error is logged here instead to keep failures
// debuggable from the browser console.
export function onMapLoadFailure(map: MapLibreMap, onFail: () => void) {
  map.on("error", (e: ErrorEvent & { tile?: unknown; sourceId?: string }) => {
    console.error("[map]", e.error, e.sourceId ? { sourceId: e.sourceId } : "");
    if (e.tile) return;
    if (isNetworkError(e.error)) onFail();
  });
}

// Refetches the style (and, through it, the TileJSON, sprites and
// glyphs) on the existing map. diff: false forces a full reload, since
// the URL hasn't changed. DOM markers and popups aren't part of the
// style, so they survive this untouched.
export function retryMapLoad(map: MapLibreMap) {
  map.setStyle(MAP_STYLE, { diff: false });
}
