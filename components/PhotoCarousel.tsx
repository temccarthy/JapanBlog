"use client";

import { useRef, useState, type ReactNode } from "react";
import PostImage from "@/components/PostImage";
import PhotoLightbox from "@/components/PhotoLightbox";
import { ChevronLeftIcon, ChevronRightIcon, ZoomInIcon } from "@/components/icons";

const placeholderGradients = [
  "from-[#cfe4fb] to-[#6fa8dc]",
  "from-[#c7f0e4] to-[#8fd9c4]",
  "from-[#ffe9ae] to-[#ffd873]",
  "from-[#ffd2c2] to-[#ff9f80]",
];

function placeholderFor(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash + seed.charCodeAt(i)) % placeholderGradients.length;
  return placeholderGradients[hash];
}

const SWIPE_THRESHOLD_PX = 40;

export default function PhotoCarousel({
  photos,
  seed,
  heightClass = "h-64 md:h-96",
  overlay,
}: {
  photos: { id: string; blobUrl: string }[];
  seed: string;
  heightClass?: string;
  overlay?: ReactNode;
}) {
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const touchStartX = useRef<number | null>(null);

  const hasPhotos = photos.length > 0;
  const canNavigate = photos.length > 1;

  function go(delta: number) {
    setIndex((current) => (current + delta + photos.length) % photos.length);
  }

  function onTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
  }

  function onTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < SWIPE_THRESHOLD_PX) return;
    go(delta > 0 ? -1 : 1);
  }

  return (
    <div
      className={`group relative ${heightClass} rounded-2xl overflow-hidden bg-shell`}
      onTouchStart={canNavigate ? onTouchStart : undefined}
      onTouchEnd={canNavigate ? onTouchEnd : undefined}
    >
      {hasPhotos ? (
        <>
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="View photo fullscreen"
            className="absolute inset-0 z-[1] cursor-zoom-in"
          >
            {photos.map((photo, i) => (
              <div
                key={photo.id}
                className="absolute inset-0 transition-opacity duration-300"
                style={{ opacity: i === index ? 1 : 0 }}
              >
                <PostImage src={photo.blobUrl} sizes="(max-width: 768px) 100vw, 1152px" />
              </div>
            ))}
          </button>
          <div className="absolute top-3 right-3 z-[1] size-9 rounded-full bg-white/0 md:group-hover:bg-white/90 text-transparent md:group-hover:text-brand-dark transition-colors flex items-center justify-center pointer-events-none">
            <ZoomInIcon className="size-[18px]" />
          </div>
        </>
      ) : (
        <div className={`absolute inset-0 bg-gradient-to-br ${placeholderFor(seed)}`} />
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent pointer-events-none" />

      {canNavigate && (
        <>
          <button
            type="button"
            onClick={() => go(-1)}
            aria-label="Previous photo"
            className="absolute left-3 top-1/2 -translate-y-1/2 z-[2] size-9 md:size-11 rounded-full bg-white/90 hover:bg-white text-brand-dark transition-colors flex items-center justify-center"
          >
            <ChevronLeftIcon className="size-[18px] md:size-[22px]" />
          </button>
          <button
            type="button"
            onClick={() => go(1)}
            aria-label="Next photo"
            className="absolute right-3 top-1/2 -translate-y-1/2 z-[2] size-9 md:size-11 rounded-full bg-white/90 hover:bg-white text-brand-dark transition-colors flex items-center justify-center"
          >
            <ChevronRightIcon className="size-[18px] md:size-[22px]" />
          </button>
        </>
      )}

      {(overlay || canNavigate) && (
        <div className="absolute inset-x-0 bottom-0 z-[2] p-5 md:p-8 text-white flex flex-col gap-3 pointer-events-none">
          {canNavigate && (
            <div className="flex gap-1.5">
              {photos.map((photo, i) => (
                <span
                  key={photo.id}
                  className={[
                    "h-1.5 rounded-full bg-white transition-all",
                    i === index ? "w-4 opacity-100" : "w-1.5 opacity-50",
                  ].join(" ")}
                />
              ))}
            </div>
          )}
          {overlay}
        </div>
      )}

      {lightboxOpen && hasPhotos && (
        <PhotoLightbox
          photos={photos}
          initialIndex={index}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  );
}
