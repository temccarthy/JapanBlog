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
}: {
  src: string;
  sizes: string;
  // For the one image on a page that's the likely LCP element (a hero or
  // the initial carousel slide) — skips lazy-loading so it starts
  // fetching immediately instead of waiting on an IntersectionObserver
  // tick, which is what Speed Insights' LCP metric penalizes.
  priority?: boolean;
}) {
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
