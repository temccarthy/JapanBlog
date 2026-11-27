"use client";

import { useEffect, useRef, useState } from "react";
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
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = failedSrc === src;
  const imgRef = useRef<HTMLImageElement>(null);
  const markFailed = () => setFailedSrc(src);

  // onError can fire before hydration attaches the handler (a server-
  // rendered <img> that fails fast), and then never fires again — so check
  // once on mount whether it already finished loading with no pixels.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) setFailedSrc(src);
  }, [src]);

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
          ref={imgRef}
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
      ref={imgRef}
      onError={markFailed}
    />
  );
}
