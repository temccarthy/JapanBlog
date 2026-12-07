"use client";

import { useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import MediaCarousel, { type MediaCarouselHandle } from "@/components/MediaCarousel";
import PhotoLinkBridge from "@/components/PhotoLinkBridge";
import type { MediaItem } from "@/lib/media";
import { buttonClasses } from "@/components/Button";
import { ChevronRightIcon, MapPinIcon, PencilIcon } from "@/components/icons";
import { cn } from "@/lib/cn";
import Comments from "@/components/Comments";
import type { Comment } from "@/lib/group-comments";
import type { ParsedLocation } from "@/lib/location";
import ShareButton from "./ShareButton";

// ssr: false — maplibre-gl touches `window` at module load (see
// PostLocationMiniMap.tsx's own comment), and this is the only way to
// keep it off the server render from this Client Component.
const PostLocationMiniMap = dynamic(() => import("@/components/PostLocationMiniMap"), {
  ssr: false,
});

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
  media,
  seed,
  title,
  publishedAtLabel,
  locations,
  postId,
  isAuthor,
  isPublished,
  comments,
  children,
}: {
  media: MediaItem[];
  seed: string;
  title: string;
  publishedAtLabel: string | null;
  // Every one of the post's locations, in display order — unlike the
  // timeline/admin list (which show only the primary), a post's own page
  // shows all of them, each linking to its own pin on the map, plus a
  // mini preview map of all of them together (lg+ only).
  locations: ParsedLocation[];
  postId: string;
  isAuthor: boolean;
  isPublished: boolean;
  comments: Comment[];
  children: ReactNode;
}) {
  const carouselRef = useRef<MediaCarouselHandle>(null);
  const [locationsOpen, setLocationsOpen] = useState(false);
  const locationLabels = locations.map((loc) => loc.locationLabel);
  const hasLocations = locations.length > 0;
  const hasMultipleLocations = locations.length > 1;
  // A draft's link 404s for every reader, so it's a preview link for the
  // author only, not something to "share".
  const shareLabel = isPublished ? "Share" : "Copy preview link";

  return (
    <>
      <div className="p-4 md:p-6">
        <MediaCarousel
          ref={carouselRef}
          media={media}
          seed={seed}
          overlay={
            <h1 className="text-[1.75rem] md:text-4xl font-bold leading-snug text-balance drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
              {title}
            </h1>
          }
        />
      </div>

      <div className="px-4 md:px-6 pb-10 lg:grid lg:grid-cols-[12rem_1fr_12rem] lg:gap-6">
        {/* Real side columns at lg+, not an inline row above the body —
            locations (if any) on the left, the date and Share/Edit on
            the right, both aligned with the top of the body in the
            middle column. That column is one reading measure wide (~75
            characters) and centred, so the body, Older/Newer and comments
            all share its edges. Below lg, all of this collapses back into the
            single header row above the body instead (its own render
            further down) — kept as a second, mobile-only copy rather
            than trying to reflow one set of elements across two very
            differently shaped layouts. */}
        <aside className="hidden lg:flex lg:flex-col lg:gap-3 lg:pt-1">
          {hasLocations && (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-bold text-subtle uppercase tracking-wide">
                {hasMultipleLocations ? "Locations" : "Location"}
              </p>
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
              {/* Centered on, and pinning, every one of this post's
                  locations together — a reader gets a sense of place
                  without leaving the article. Non-interactive (see the
                  component itself), so the Link below is what makes it
                  clickable through to the real map. */}
              <Link href={`/map?post=${postId}`} className="block">
                <PostLocationMiniMap locations={locations} />
              </Link>
            </div>
          )}
        </aside>

        <div className="max-w-[35rem] w-full mx-auto">
          {/* Mobile/tablet only (below lg) — date, location info, and
              Share/Edit all together in one row above the body, since
              there's no side column to put them in yet. */}
          <div className="lg:hidden mb-4 flex items-start justify-between gap-2">
            <div className="relative min-w-0 flex-1">
              <div className="flex flex-col gap-0.5">
                {publishedAtLabel && (
                  <p className="text-sm text-subtle">{publishedAtLabel}</p>
                )}
                {!hasMultipleLocations &&
                  locationLabels.map((label, i) => (
                    <Link
                      key={i}
                      href={`/map?post=${postId}&loc=${i}`}
                      className="flex items-center gap-1 text-sm text-subtle hover:text-brand-dark"
                    >
                      <MapPinIcon className="size-3.5 shrink-0" />
                      <span className="break-words">{label}</span>
                    </Link>
                  ))}
                {hasMultipleLocations && (
                  <>
                    <button
                      type="button"
                      onClick={() => setLocationsOpen((open) => !open)}
                      aria-expanded={locationsOpen}
                      className="flex items-center gap-1 text-sm text-subtle hover:text-brand-dark"
                    >
                      <MapPinIcon className="size-3.5 shrink-0" />
                      Multiple locations
                      <ChevronRightIcon
                        className={cn(
                          "size-3.5 shrink-0 transition-transform",
                          locationsOpen && "rotate-90",
                        )}
                      />
                    </button>
                    {locationsOpen && (
                      <ul className="absolute top-full left-0 z-10 mt-1 min-w-[12rem] max-w-[80vw] rounded-xl border-2 border-line bg-surface shadow-md overflow-hidden">
                        {locationLabels.map((label, i) => (
                          <li key={i}>
                            <Link
                              href={`/map?post=${postId}&loc=${i}`}
                              className="flex items-center gap-1.5 px-3 py-2 text-sm text-subtle hover:bg-hover hover:text-brand-dark"
                            >
                              <MapPinIcon className="size-3.5 shrink-0" />
                              <span className="truncate">{label}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ShareButton title={title} label={shareLabel} />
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
            <p className="mt-8 text-center text-sm text-subtle text-balance">
              Don&apos;t want to miss a post?{" "}
              <Link href="/subscriptions" className="font-semibold text-brand hover:text-brand-dark">
                Subscribe
              </Link>{" "}
              to get new posts by email.
            </p>
          )}
        </div>

        <div className="hidden lg:flex lg:flex-col lg:gap-2 lg:pt-1">
          {publishedAtLabel && (
            <p className="text-sm text-subtle whitespace-nowrap text-center mb-1">{publishedAtLabel}</p>
          )}
          <ShareButton fullWidth title={title} label={shareLabel} />
          {isAuthor && (
            <Link
              href={`/admin/posts/${postId}/edit`}
              className={buttonClasses({ variant: "ghost", fullWidth: true })}
              aria-label="Edit"
            >
              <PencilIcon className="size-[18px]" />
              <span>Edit</span>
            </Link>
          )}
        </div>
      </div>
    </>
  );
}
