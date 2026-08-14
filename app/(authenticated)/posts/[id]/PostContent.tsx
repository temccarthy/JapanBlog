"use client";

import { useRef, type ReactNode } from "react";
import Link from "next/link";
import PhotoCarousel, { type PhotoCarouselHandle } from "@/components/PhotoCarousel";
import PhotoLinkBridge from "@/components/PhotoLinkBridge";
import { buttonClasses } from "@/components/Button";
import { PencilIcon } from "@/components/icons";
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
        <PhotoLinkBridge onPhotoLinkClick={(index) => carouselRef.current?.open(index)}>
          {children}
        </PhotoLinkBridge>

        <Comments
          postId={postId}
          comments={comments}
          isAuthor={isAuthor}
          isPublished={isPublished}
        />
      </div>
    </>
  );
}
