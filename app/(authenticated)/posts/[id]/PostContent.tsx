"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import PhotoCarousel, { type PhotoCarouselHandle } from "@/components/PhotoCarousel";
import PhotoLinkBridge from "@/components/PhotoLinkBridge";
import { buttonClasses } from "@/components/Button";
import { MapPinIcon, PencilIcon } from "@/components/icons";
import Comments from "@/components/Comments";
import type { Comment } from "@/lib/group-comments";
import ShareButton from "./ShareButton";

// Owns the one thing the carousel and the post body both need to share: a
// way for a `[caption](photo:N)` link inside the body to open the SAME
// lightbox the carousel uses, at that specific photo — hence a single
// client component holding the ref, rather than each rendering its own.
//
// `children` here is the ALREADY-rendered, already-sanitized post body —
// built server-side by the page above (see posts/[id]/page.tsx) via
// SanitizedMarkdown, which is deliberately not a Client Component itself.
// Only PhotoLinkBridge below needs real client JS (a delegated click
// listener); wrapping the pre-built tree in it, rather than having this
// component call SanitizedMarkdown itself, keeps the raw post body from
// ever crossing the server/client boundary — only the safe, already-
// sanitized output does.
export default function PostContent({
  photos,
  seed,
  title,
  publishedAtLabel,
  locationLabel,
  postId,
  isAuthor,
  isPublished,
  comments,
  children,
}: {
  photos: { id: string; blobUrl: string }[];
  seed: string;
  title: string;
  publishedAtLabel: string | null;
  locationLabel: string | null;
  postId: string;
  isAuthor: boolean;
  isPublished: boolean;
  comments: Comment[];
  children: ReactNode;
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
            <h1 className="text-xl md:text-3xl font-extrabold leading-tight text-balance drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
              {title}
            </h1>
          }
        />
      </div>

      <div className="px-4 md:px-6 pb-10 max-w-2xl mx-auto">
        {/* Plain flex-wrap, not a breakpoint (sm: or @container alike) —
            any fixed cutoff wraps or doesn't based on viewport/container
            size, not on whether the date/location text actually fits next
            to the buttons, which varies with their length. flex-wrap lets
            the browser's layout engine wrap only when the content
            genuinely doesn't fit on one line. */}
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <div className="flex flex-col gap-0.5">
            {publishedAtLabel && (
              <p className="text-sm text-subtle">{publishedAtLabel}</p>
            )}
            {locationLabel && (
              <Link
                href={`/map?post=${postId}`}
                className="flex items-center gap-1 text-sm text-subtle hover:text-brand-dark"
              >
                <MapPinIcon className="size-3.5" />
                {locationLabel}
              </Link>
            )}
          </div>
          <div className="flex items-center gap-2">
            <ShareButton />
            {isAuthor && (
              <Link
                href={`/admin/posts/${postId}/edit`}
                className={buttonClasses({ variant: "ghost" })}
                aria-label="Edit"
              >
                <PencilIcon className="size-[18px]" />
                <span className="hidden sm:inline">Edit</span>
              </Link>
            )}
          </div>
        </div>
        <PhotoLinkBridge onPhotoLinkClick={(index) => carouselRef.current?.open(index)}>
          {children}
        </PhotoLinkBridge>

        <Comments
          postId={postId}
          comments={comments}
          isAuthor={isAuthor}
          isPublished={isPublished}
        />

        {!isAuthor && (
          <p className="mt-8 text-center text-sm text-subtle">
            Don&apos;t want to miss a post?{" "}
            <Link href="/subscriptions" className="font-semibold text-brand hover:text-brand-dark">
              Subscribe
            </Link>{" "}
            to get new posts by email.
          </p>
        )}
      </div>
    </>
  );
}
