"use client";

import { useImperativeHandle, useRef, useState, type Ref, type ReactNode } from "react";
import PostImage from "@/components/PostImage";
import PhotoLightbox from "@/components/PhotoLightbox";
import SwipeableStage, { type SwipeableStageHandle } from "@/components/SwipeableStage";
import { placeholderGradientFor } from "@/lib/placeholderGradient";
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
  const stageRef = useRef<SwipeableStageHandle>(null);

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

  return (
    <div
      className={`group relative ${heightClass} rounded-2xl overflow-hidden bg-shell`}
    >
      {hasPhotos ? (
        <>
          <SwipeableStage
            className="absolute inset-0 z-[1]"
            index={index}
            count={photos.length}
            onIndexChange={setIndex}
            navEnabled={canNavigate}
            dragEnabled={canNavigate}
            ref={stageRef}
            renderSlide={(i) => {
              const image = (
                // Only the active photo is ever mounted at full quality —
                // all of `photos` stacked with opacity toggling (the
                // original approach) put every image in the same
                // on-screen rect, so Next's viewport-based lazy loading
                // treated all of them as visible and fetched the whole
                // gallery on mount regardless of which one was showing.
                // The neighbor slides here are only ever partially
                // visible mid-drag, so loading them isn't the same cost.
                <PostImage
                  src={photos[i].blobUrl}
                  sizes="(max-width: 768px) 100vw, 1152px"
                  priority={i === 0}
                />
              );
              // Only the active slide is a real, focusable control — a
              // button on every slide would give screen readers/tab order
              // three identically-labeled "View photo fullscreen" buttons,
              // two of which silently do nothing when activated.
              //
              // key={photos[i].id}: SwipeableStage's 3 slide positions are
              // fixed divs that just get called with a different `i` as
              // `index` changes — without a key tied to the photo's own
              // identity, React reuses the same <Image> DOM node across a
              // swipe (same position, same element shape) and merely
              // patches its `src`, which can leave that Image's internal
              // load/placeholder state stuck mid-transition from the
              // previous photo if it swaps before that photo finished
              // loading. The key forces a clean remount per photo instead.
              return i === index ? (
                <button
                  key={photos[i].id}
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  aria-label="View photo fullscreen"
                  className="relative block size-full cursor-zoom-in"
                >
                  {image}
                </button>
              ) : (
                <div key={photos[i].id} className="relative size-full">
                  {image}
                </div>
              );
            }}
          />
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
            onClick={() => stageRef.current?.slideTo(-1)}
            aria-label="Previous photo"
            className="absolute left-3 top-1/2 -translate-y-1/2 z-[2] size-9 md:size-11 rounded-full bg-white/90 hover:bg-white text-brand-dark transition-colors flex items-center justify-center"
          >
            <ChevronLeftIcon className="size-[18px] md:size-[22px]" />
          </button>
          <button
            type="button"
            onClick={() => stageRef.current?.slideTo(1)}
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
        // key={index}: PhotoLightbox only seeds its own index state from
        // initialIndex once, at mount. Without this key, calling open(i)
        // again while the lightbox is already open (e.g. a second in-body
        // photo link clicked before closing the first) leaves it mounted
        // with its stale internal index instead of jumping to the new one.
        <PhotoLightbox
          key={index}
          photos={photos}
          initialIndex={index}
          onClose={() => setLightboxOpen(false)}
        />
      )}
    </div>
  );
}
