import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The scratch server (scripts/dev-scratch.mts) and each browser test group
    // (scripts/e2e.mts) build into their own .next-* folder so they can run
    // alongside `npm run dev` — same generated output as .next/**.
    ".next-*/**",
    // Vendored maplibre-gl worker chunks (scripts/copy-maplibre-worker.mjs
    // copies them from node_modules into public/ verbatim, minified) —
    // not our source, shouldn't be linted as if it were.
    "public/maplibre-gl-worker.mjs",
    "public/maplibre-gl-shared.mjs",
    // Locally installed (gitignored) impeccable design skill: vendored,
    // minified helper scripts, not our source.
    ".claude/skills/impeccable/**",
  ]),
]);

export default eslintConfig;
