import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next 16 refuses to run a second `next dev` in the same project
  // directory regardless of port — the lock lives at
  // `<distDir>/dev/lock`, keyed off distDir, not the port. Overriding
  // distDir (the scratch server and the browser tests set NEXT_DIST_DIR)
  // gives each extra server its own lock, so it can run alongside the normal
  // `npm run dev` on port 3000 instead of refusing to start.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The always-throwing app/(authenticated)/e2e-throw/page.e2e.tsx exists
  // only for tests/e2e/error-page.spec.ts. The `e2e.tsx` extension makes
  // Next treat it as a page only when E2E_ENABLE_THROW_PAGE=1 (set by
  // playwright.config.ts and scripts/dev-scratch.mts), so it's never in
  // the route table of a normal dev or production build.
  pageExtensions: [
    "tsx",
    "ts",
    "jsx",
    "js",
    ...(process.env.E2E_ENABLE_THROW_PAGE === "1" ? ["e2e.tsx"] : []),
  ],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
  },
};

export default nextConfig;
