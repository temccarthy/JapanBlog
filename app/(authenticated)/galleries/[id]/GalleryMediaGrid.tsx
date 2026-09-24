"use client";

import { useState } from "react";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import MediaLightbox from "@/components/MediaLightbox";
import { ZoomInIcon } from "@/components/icons";
import type { MediaItem } from "@/lib/media";

// The gallery's default viewing experience (as opposed to a post's hero
// carousel): every photo/video laid out in a responsive grid — 1 column on
// a narrow phone up to 4 on desktop — rather than one item at a time.
// Tapping any tile opens the same MediaLightbox a post's carousel uses, at
// that specific item — a video tile shows its still with a play badge
// (VideoStill) rather than playing inline in the grid.
export default function GalleryMediaGrid({ media }: { media: MediaItem[] }) {
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  if (media.length === 0) return null;

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
        {media.map((item, index) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setLightboxIndex(index)}
            aria-label={item.type === "video" ? "View video fullscreen" : "View photo fullscreen"}
            className="group relative aspect-square rounded-xl overflow-hidden cursor-zoom-in"
          >
            {item.type === "photo" ? (
              <PostImage
                src={item.blobUrl}
                sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
                priority={index === 0}
              />
            ) : (
              <VideoStill
                youtubeId={item.youtubeId}
                seed={item.id}
                sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, (max-width: 1024px) 33vw, 25vw"
                priority={index === 0}
              />
            )}
            <div className="absolute top-2 right-2 size-8 rounded-full bg-white/0 md:group-hover:bg-white/90 text-transparent md:group-hover:text-brand-dark transition-colors flex items-center justify-center pointer-events-none">
              <ZoomInIcon className="size-4" />
            </div>
          </button>
        ))}
      </div>

      {lightboxIndex !== null && (
        // key: same reasoning as MediaCarousel's own MediaLightbox mount —
        // it only seeds its internal index from initialIndex once, at
        // mount, so a second tile clicked while already open needs a fresh
        // instance to actually jump there.
        <MediaLightbox
          key={lightboxIndex}
          media={media}
          initialIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </>
  );
}
