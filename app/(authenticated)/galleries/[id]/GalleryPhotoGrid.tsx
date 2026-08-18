"use client";

import { useState } from "react";
import PostImage from "@/components/PostImage";
import PhotoLightbox from "@/components/PhotoLightbox";
import { ZoomInIcon } from "@/components/icons";

// The gallery's default viewing experience (as opposed to a post's hero
// carousel): every photo laid out in a responsive grid — 1 column on a
// narrow phone up to 4 on desktop — rather than one photo at a time.
// Tapping any tile still opens the same PhotoLightbox a post's carousel
// uses, at that specific photo.
export default function GalleryPhotoGrid({
  photos,
}: {
  photos: { id: string; blobUrl: string }[];
}) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  if (photos.length === 0) return null;

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
        {photos.map((photo, index) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => setLightboxIndex(index)}
            aria-label="View photo fullscreen"
            className="group relative aspect-square rounded-xl overflow-hidden cursor-zoom-in"
          >
            <PostImage
              src={photo.blobUrl}
              sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
              priority={index === 0}
            />
            <div className="absolute top-2 right-2 size-8 rounded-full bg-white/0 md:group-hover:bg-white/90 text-transparent md:group-hover:text-brand-dark transition-colors flex items-center justify-center pointer-events-none">
              <ZoomInIcon className="size-4" />
            </div>
          </button>
        ))}
      </div>

      {lightboxIndex !== null && (
        // key: same reasoning as PhotoCarousel's own PhotoLightbox mount —
        // it only seeds its internal index from initialIndex once, at
        // mount, so a second tile clicked while already open needs a fresh
        // instance to actually jump there.
        <PhotoLightbox
          key={lightboxIndex}
          photos={photos}
          initialIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </>
  );
}
