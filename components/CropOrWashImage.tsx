"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { shouldCrop } from "@/lib/crop-or-wash";

// One image in the post's media viewer, a fixed box whose shape rarely
// matches the photo's. Crops to fill when that cuts little enough
// (lib/crop-or-wash.ts); otherwise shows the whole image over a soft,
// desaturated wash made from itself, so the box never has empty bars.
// Used for photos (PostImage) and video stills (VideoStill) alike.
export default function CropOrWashImage({
  src,
  sizes,
  priority,
  onError,
}: {
  src: string;
  sizes: string;
  priority?: boolean;
  onError?: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxRatio, setBoxRatio] = useState(0);
  const [imageRatio, setImageRatio] = useState(0);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (height > 0) setBoxRatio(width / height);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  // Until both are known this is false: the whole photo over the wash,
  // which never cuts anything. next/image calls onLoad for a photo that
  // finished loading before hydration too, so the ratio always arrives.
  const crop = shouldCrop(boxRatio, imageRatio);

  return (
    <div ref={boxRef} className="absolute inset-0 overflow-hidden">
      {!crop && (
        // Decorative. Same URL as the photo, so the browser fetches it once.
        // Heavy blur plus low saturation turns it into a tone rather than a
        // ghost of the photo; scaled up to hide the blur's soft edges.
        <Image
          src={src}
          alt=""
          fill
          sizes="64px"
          className="object-cover scale-150 [filter:blur(56px)_saturate(0.55)_brightness(0.8)]"
          unoptimized
          aria-hidden
        />
      )}
      <Image
        src={src}
        alt=""
        fill
        sizes={sizes}
        className={crop ? "object-cover" : "object-contain"}
        unoptimized
        priority={priority}
        onLoad={(e) => {
          const { naturalWidth, naturalHeight } = e.currentTarget;
          if (naturalWidth > 0 && naturalHeight > 0) setImageRatio(naturalWidth / naturalHeight);
        }}
        onError={onError}
      />
    </div>
  );
}
