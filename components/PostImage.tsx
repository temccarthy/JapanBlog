import Image from "next/image";

// unoptimized: photos are already downscaled/compressed client-side before
// upload (lib/re-encode-photo.ts), so Next's Image Optimizer would just be
// redundant re-work — and its SSRF guard can false-positive on Blob's
// hostname depending on the resolving network path (e.g. NAT64). The
// browser fetches directly from Blob storage instead.
export default function PostImage({
  src,
  sizes,
}: {
  src: string;
  sizes: string;
}) {
  return (
    <Image
      src={src}
      alt=""
      fill
      sizes={sizes}
      className="object-cover"
      unoptimized
    />
  );
}
