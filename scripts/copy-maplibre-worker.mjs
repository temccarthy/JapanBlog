// Copies maplibre-gl's worker script (plus the sibling chunk it imports)
// into public/ so it can be served from a plain, predictable static URL.
// maplibre-gl otherwise derives the worker's URL from `import.meta.url`
// of its own bundled module (see lib/maplibre-worker-config.ts for the
// full story) — that derivation silently breaks under Turbopack, leaving
// vector tiles stuck loading forever with no error. Runs on every `npm
// install` (see package.json's "postinstall") so it can never drift from
// whatever maplibre-gl version is actually installed.
import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// maplibre-gl-worker.mjs has a relative `import ... from
// "./maplibre-gl-shared.mjs"` baked in, so both files need to land in
// the same directory (public/'s root) for that import to resolve.
for (const file of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) {
  const src = fileURLToPath(import.meta.resolve(`maplibre-gl/dist/${file}`));
  const dest = fileURLToPath(new URL(`../public/${file}`, import.meta.url));
  copyFileSync(src, dest);
  console.log(`Copied ${src} -> ${dest}`);
}
