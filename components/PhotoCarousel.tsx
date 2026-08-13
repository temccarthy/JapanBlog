"use client";

import { useImperativeHandle, useState, type Ref, type ReactNode } from "react";
import PostImage from "@/components/PostImage";
import PhotoLightbox from "@/components/PhotoLightbox";
import { placeholderGradientFor } from "@/lib/placeholderGradient";
import { useSwipeNav } from "@/lib/useSwipeNav";
import { cn } from "@/lib/cn";
import { ChevronLeftIcon, ChevronRightIcon, ZoomInIcon } from "@/components/icons";

export interface PhotoCarouselHandle {
  // Lets a photo link in the post body (see lib/sanitize.tsx) jump this
  // carousel straight to fullscreen on a specific photo.
  open: (index: number) => void;
}

// React 19 lets a function component accept `ref` as a plain prop instead
// of wrapping in forwardRef — used here for that reason alone (one fewer
// layer, no separate forwardRef import). A "missing key" warning that
// briefly showed up on this component's routes turned out to be unrelated
// to forwardRef (see PostContent.tsx's comment for the actual cause and
// fix); nothing here is standing in for that.
export default function PhotoCarousel({
  photos,
  seed,
  heightClass = "h-64 md:h-96",
  overlay,
  ref,
}: {
  photos: { id: string; blobUrl: string }[];
  seed: string;
  heightClass?: string;
  overlay?: ReactNode;
  ref?: Ref<PhotoCarouselHandle>;
}) {
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useImperativeHandle(
    ref,
    () => ({
      open(i: number) {
        if (i < 0 || i >= photos.length) return;
        setIndex(i);
        setLightboxOpen(true);
      },
    }),
    [photos.length],
  );

  const hasPhotos = photos.length > 0;
  const canNavigate = photos.length > 1;

  function go(delta: number) {
    setIndex((current) => (current + delta + photos.length) % photos.length);
  }

  const swipeHandlers = useSwipeNav(go, canNavigate);

  return (
    <div
      className={`group relative ${heightClass} rounded-2xl overflow-hidden bg-shell`}
      {...swipeHandlers}
    >
      {hasPhotos ? (
        <>
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label="View photo fullscreen"
            className="absolute inset-0 z-[1] cursor-zoom-in"
          >
            {/* Only the active photo is ever mounted — all of `photos`
                stacked with opacity toggling (the previous approach) put
                every image in the same on-screen rect, so Next's
                viewport-based lazy loading treated all of them as visible
                and fetched the whole gallery on mount regardless of which
                one was showing. */}
            <PostImage
              key={photos[index].id}
              src={photos[index].blobUrl}
              sizes="(max-width: 768px) 100vw, 1152px"
            />
          </button>
          <div className="absolute top-3 right-3 z-[1] size-9 rounded-full bg-white/0 md:group-hover:bg-white/90 text-transparent md:group-hover:text-brand-dark transition-colors flex items-center justify-center pointer-events-none">
            <ZoomInIcon className="size-[18px]" />
          </div>
        </>
      ) : (
        <div className={`absolute inset-0 bg-gradient-to-br ${placeholderGradientFor(seed)}`} />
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
                  className={cn(
                    "h-1.5 rounded-full bg-white transition-all",
                    i === index ? "w-4 opacity-100" : "w-1.5 opacity-50",
                  )}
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
