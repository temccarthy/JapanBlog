import { setWorkerUrl } from "maplibre-gl";

// maplibre-gl derives its worker script's URL from `import.meta.url` of
// its own bundled module (see node_modules/maplibre-gl/dist/
// maplibre-gl-dev.mjs's defaultWorkerUrl()) — under Turbopack, that
// doesn't resolve to a real http(s) URL, so the derivation silently
// returns an empty string and the worker never does anything useful. The
// symptom is confusing: no thrown error, no failed network request, no
// console warning — vector tile sources just sit in "loading" forever
// while raster sources (which don't need the worker) load fine. Pointing
// explicitly at a plain static copy (public/maplibre-gl-worker.mjs, kept
// in sync by scripts/copy-maplibre-worker.mjs on every `npm install`)
// sidesteps that derivation entirely.
//
// Side-effect-only module — import it (not any of its exports) before
// constructing any maplibre-gl Map. Setting this after a Map already
// requested its workers would be a no-op for that Map.
setWorkerUrl("/maplibre-gl-worker.mjs");
