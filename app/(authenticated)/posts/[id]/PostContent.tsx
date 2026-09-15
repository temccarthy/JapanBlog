"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import PhotoCarousel, { type PhotoCarouselHandle } from "@/components/PhotoCarousel";
import PhotoLinkBridge from "@/components/PhotoLinkBridge";
import { buttonClasses } from "@/components/Button";
import { MapPinIcon, PencilIcon } from "@/components/icons";
import { cn } from "@/lib/cn";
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
  locationLabels,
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
  // Every one of the post's locations, in display order — unlike the
  // timeline/admin list (which show only the primary), a post's own page
  // shows all of them, each linking to its own pin on the map.
  locationLabels: string[];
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
        {/* Never wraps the button group below the date/location column —
            on a narrow phone, a multi-location post would otherwise push
            Share (and Edit) down under the text. Instead the button group
            itself goes vertical (below) when there are two of them, which
            keeps its footprint narrow enough to stay beside the text. */}
        <div className="mb-4 flex items-start justify-between gap-2">
          <div className="flex flex-col gap-0.5 min-w-0 flex-1">
            {publishedAtLabel && (
              <p className="text-sm text-subtle">{publishedAtLabel}</p>
            )}
            {locationLabels.map((label, i) => (
              <Link
                key={i}
                href={`/map?post=${postId}&loc=${i}`}
                className="flex items-center gap-1 text-sm text-subtle hover:text-brand-dark"
              >
                <MapPinIcon className="size-3.5 shrink-0" />
                <span className="break-words">{label}</span>
              </Link>
            ))}
          </div>
          <div
            className={cn(
              "flex gap-2 shrink-0",
              // Two buttons (author view): stack them vertically below
              // the sm breakpoint so the group stays one button wide
              // instead of pushing itself below the text; a single
              // button (reader view) never needs to.
              isAuthor ? "flex-col items-end sm:flex-row sm:items-center" : "items-center",
            )}
          >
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
