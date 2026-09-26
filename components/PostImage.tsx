import Image from "next/image";

// unoptimized: photos are already downscaled/compressed client-side before
// upload (lib/re-encode-photo.ts), so Next's Image Optimizer would just be
// redundant re-work — and its SSRF guard can false-positive on Blob's
// hostname depending on the resolving network path (e.g. NAT64). The
// browser fetches directly from Blob storage instead.
export default function PostImage({
  src,
  sizes,
  priority,
  fit = "cover",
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
}) {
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
    />
  );
}
