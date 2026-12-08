"use client";

import { useState } from "react";
import Image from "next/image";
import { placeholderGradientFor } from "@/lib/placeholderGradient";

// unoptimized: photos are already downscaled/compressed client-side before
// upload (lib/re-encode-photo.ts), so Next's Image Optimizer would just be
// redundant re-work — and its SSRF guard can false-positive on Blob's
// hostname depending on the resolving network path (e.g. NAT64). The
// browser fetches directly from Blob storage instead.
//
// Falls back to a placeholder gradient (the same one VideoStill and empty
// posts use) when the image can't load — most likely an external image
// whose source has gone away (016-external-images/plan.md §6), but a
// missing blob degrades the same way rather than showing a broken icon.
export default function PostImage({
  src,
  sizes,
  priority,
  fit = "cover",
  seed,
  onNaturalSize,
}: {
  src: string;
  sizes: string;
  // For the one image on a page that's the likely LCP element (a hero or
  // the initial carousel slide) — skips lazy-loading so it starts
  // fetching immediately instead of waiting on an IntersectionObserver
  // tick, which is what Speed Insights' LCP metric penalizes.
  priority?: boolean;
  // "contain" shows the whole photo over a blurred, darkened copy of itself
  // (for the carousel, where cropping a portrait to a wide stage loses most
  // of it). Thumbnails and grid tiles keep the default "cover".
  fit?: "cover" | "contain";
  // Picks the placeholder gradient; defaults to the src.
  seed?: string;
  // Reports the photo's real pixel size once it has loaded. Photos have no
  // stored dimensions, so the post page's carousel measures the first one
  // here to shape its stage (019-post-page-redesign/plan.md §1).
  onNaturalSize?: (width: number, height: number) => void;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = failedSrc === src;
  // An image that fails before hydration is still caught: next/image
  // replays a pre-hydration error to onError whenever one is set (it
  // re-assigns img.src in its ref callback), so no separate mount-time
  // `complete && naturalWidth === 0` check is needed — and that check would
  // risk false placeholders on browsers that report a not-yet-loaded lazy
  // image as complete.
  const markFailed = () => setFailedSrc(src);
  const reportSize = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (naturalWidth > 0 && naturalHeight > 0) onNaturalSize?.(naturalWidth, naturalHeight);
  };

  if (failed) {
    return (
      <div
        className={`absolute inset-0 bg-gradient-to-br ${placeholderGradientFor(seed ?? src)}`}
      />
    );
  }

  if (fit === "contain") {
    return (
      <>
        {/* Decorative backdrop. Same URL as the foreground, so the browser
            fetches it once. Scaled up to hide the blur's soft edges. */}
        <Image
          src={src}
          alt=""
          fill
          sizes="64px"
          className="object-cover scale-110 blur-2xl brightness-50"
          unoptimized
          aria-hidden
        />
        <Image
          src={src}
          alt=""
          fill
          sizes={sizes}
          className="object-contain"
          unoptimized
          priority={priority}
          onLoad={reportSize}
          onError={markFailed}
        />
      </>
    );
  }
  return (
    <Image
      src={src}
      alt=""
      fill
      sizes={sizes}
      className="object-cover"
      unoptimized
      priority={priority}
      onLoad={reportSize}
      onError={markFailed}
    />
  );
}
