"use client";

import { useRef, type ReactNode } from "react";
import PhotoCarousel, { type PhotoCarouselHandle } from "@/components/PhotoCarousel";
import SanitizedMarkdown, { type MarkdownPhoto } from "@/lib/sanitize";

// Owns the one thing the carousel and the post body both need to share: a
// way for a `[caption](photo:N)` link inside the body to open the SAME
// lightbox the carousel uses, at that specific photo — hence a single
// client component holding the ref, rather than each rendering its own.
export default function PostContent({
  photos,
  seed,
  overlay,
  body,
  children,
}: {
  photos: MarkdownPhoto[];
  seed: string;
  overlay: ReactNode;
  body: string;
  children?: ReactNode;
}) {
  const carouselRef = useRef<PhotoCarouselHandle>(null);

  return (
    <>
      <div className="p-4 md:p-6">
        <PhotoCarousel ref={carouselRef} photos={photos} seed={seed} overlay={overlay} />
      </div>

      <div className="px-4 md:px-6 pb-10 max-w-2xl mx-auto">
        {children}
        <SanitizedMarkdown
          body={body}
          photos={photos}
          onPhotoLinkClick={(index) => carouselRef.current?.open(index)}
        />
      </div>
    </>
  );
}
