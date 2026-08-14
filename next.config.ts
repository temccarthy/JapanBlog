import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next 16 refuses to run a second `next dev` in the same project
  // directory regardless of port — the lock lives at
  // `<distDir>/dev/lock`, keyed off distDir, not the port. Overriding
  // distDir (only scripts/run-e2e-dev.sh sets NEXT_DIST_DIR) gives that
  // second server its own lock, so it can run alongside the normal `npm
  // run dev` on port 3000 instead of refusing to start.
  distDir: process.env.NEXT_DIST_DIR || ".next",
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
