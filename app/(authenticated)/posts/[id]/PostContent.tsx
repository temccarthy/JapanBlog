"use client";

import { useRef } from "react";
import Link from "next/link";
import PhotoCarousel, { type PhotoCarouselHandle } from "@/components/PhotoCarousel";
import SanitizedMarkdown, { type MarkdownPhoto } from "@/lib/sanitize";
import { buttonClasses } from "@/components/Button";
import { PencilIcon } from "@/components/icons";
import ShareButton from "./ShareButton";

// Owns the one thing the carousel and the post body both need to share: a
// way for a `[caption](photo:N)` link inside the body to open the SAME
// lightbox the carousel uses, at that specific photo — hence a single
// client component holding the ref, rather than each rendering its own.
//
// Takes plain data (title/publishedAtLabel/postId/isAuthor) rather than
// pre-built JSX from the Server Component page above it, and builds the
// overlay/actions markup itself — not just a style choice: passing two
// separate JSX-bearing props (overlay + a children/actions slot) across
// the server/client boundary into this same component was the one thing
// that changed when a spurious "missing key, check PhotoCarousel" console
// warning started showing up on this route.
export default function PostContent({
  photos,
  seed,
  body,
  title,
  publishedAtLabel,
  postId,
  isAuthor,
}: {
  photos: MarkdownPhoto[];
  seed: string;
  body: string;
  title: string;
  publishedAtLabel: string | null;
  postId: string;
  isAuthor: boolean;
}) {
  const carouselRef = useRef<PhotoCarouselHandle>(null);

  return (
    <>
      <div className="p-4 md:p-6">
        <PhotoCarousel
          ref={carouselRef}
          photos={photos}
          seed={seed}
          overlay={
            <div>
              {publishedAtLabel && (
                <p className="text-sm font-semibold opacity-90 mb-1">{publishedAtLabel}</p>
              )}
              <h1 className="text-xl md:text-3xl font-extrabold leading-tight text-balance">
                {title}
              </h1>
            </div>
          }
        />
      </div>

      <div className="px-4 md:px-6 pb-10 max-w-2xl mx-auto">
        <div className="mb-4 flex items-center gap-2">
          <ShareButton />
          {isAuthor && (
            <Link
              href={`/admin/posts/${postId}/edit`}
              className={buttonClasses({ variant: "ghost" })}
            >
              <PencilIcon className="size-[18px]" />
              Edit
            </Link>
          )}
        </div>
        <SanitizedMarkdown
          body={body}
          photos={photos}
          onPhotoLinkClick={(index) => carouselRef.current?.open(index)}
        />
      </div>
    </>
  );
}
