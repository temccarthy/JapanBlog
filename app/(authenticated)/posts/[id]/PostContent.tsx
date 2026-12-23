"use client";

import { useRef, useSyncExternalStore, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import MediaCarousel, { type MediaCarouselHandle } from "@/components/MediaCarousel";
import PhotoLinkBridge from "@/components/PhotoLinkBridge";
import type { MediaItem } from "@/lib/media";
import { buttonClasses } from "@/components/Button";
import { ChevronRightIcon, MapPinIcon, PencilIcon } from "@/components/icons";
import OverflowMenu from "@/components/OverflowMenu";
import Comments from "@/components/Comments";
import DateTooltip from "@/components/DateTooltip";
import { formatDate } from "@/lib/format-date";
import SignOff from "@/components/SignOff";
import type { Comment } from "@/lib/group-comments";
import type { ParsedLocation } from "@/lib/location";
import ShareButton from "./ShareButton";

// ssr: false — maplibre-gl touches `window` at module load (see
// PostLocationMiniMap.tsx's own comment), and this is the only way to
// keep it off the server render from this Client Component.
const PostLocationMiniMap = dynamic(() => import("@/components/PostLocationMiniMap"), {
  ssr: false,
});

// The mini map is a MapLibre instance (a WebGL context), so it is mounted
// in exactly one place: the left column from lg up, after the body below
// it. CSS alone can't do that without mounting both. Server snapshot is
// false; the map itself is client-only anyway (ssr: false above).
// The small map is a picture inside a link, so the link needs words.
const MAP_LINK_LABEL = "Map of this post's places";

const DESKTOP_QUERY = "(min-width: 1024px)";
function useIsDesktop() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(DESKTOP_QUERY);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => false,
  );
}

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
  publishedAt,
  locations,
  postId,
  isAuthor,
  isPublished,
  comments,
  adjacentPosts,
  children,
}: {
  media: MediaItem[];
  seed: string;
  title: string;
  publishedAt: Date | null;
  // Every one of the post's locations, in display order — unlike the
  // timeline/admin list (which show only the primary), a post's own page
  // shows all of them, each linking to its own pin on the map, plus a
  // mini preview map of all of them together (lg+ only).
  locations: ParsedLocation[];
  postId: string;
  isAuthor: boolean;
  isPublished: boolean;
  comments: Comment[];
  // Older/Newer. Passed separately from the body so it can sit between the
  // sign-off and the replies.
  adjacentPosts: ReactNode;
  children: ReactNode;
}) {
  const carouselRef = useRef<MediaCarouselHandle>(null);
  const isDesktop = useIsDesktop();
  const locationLabels = locations.map((loc) => loc.locationLabel);
  const hasLocations = locations.length > 0;
  // A draft's link 404s for every reader, so it's a preview link for the
  // author only, not something to "share".
  const shareLabel = isPublished ? "Share" : "Copy preview link";

  const placeLinks = locationLabels.map((label, i) => (
    <Link
      key={i}
      href={`/map?post=${postId}&loc=${i}`}
      // py-1.5 around a 20px line: the same 32px tap row as min-h-8, but
      // the pin stays on the first line when a long name wraps.
      className="flex items-start gap-1 py-1.5 lg:py-0 text-sm text-subtle hover:text-brand-dark"
    >
      <MapPinIcon className="size-3.5 shrink-0 mt-[0.1875rem]" />
      <span className="break-words">{label}</span>
    </Link>
  ));

  return (
    <>
      <div className="p-4 md:p-6 pb-0 md:pb-0">
        <MediaCarousel ref={carouselRef} media={media} seed={seed} />
      </div>

      <div className="px-4 md:px-6 pt-5 pb-10 lg:grid lg:grid-cols-[12rem_1fr_12rem] lg:gap-6">
        {/* Real side columns at lg+: places and the mini map on the left,
            the date and Share/Edit on the right, both aligned with the top
            of the title in the middle column. That column is one reading
            measure wide and centred, so the title, body, replies and
            Older/Newer all share its edges. Below lg, the date with the
            places under it sits beside Share/Edit in a row above the title
            (each set is its own copy, not one reflowed across two
            layouts). */}
        <aside className="hidden lg:flex lg:flex-col lg:gap-3 lg:pt-2">
          {hasLocations && (
            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-bold text-subtle uppercase tracking-wide">
                {locations.length > 1 ? "Locations" : "Location"}
              </p>
              {placeLinks}
              {/* Pins every one of this post's locations together. Not
                  interactive itself (see the component), so the Link is
                  what makes it clickable through to the real map. */}
              {isDesktop && (
                <Link aria-label={MAP_LINK_LABEL} href={`/map?post=${postId}`} className="block">
                  <PostLocationMiniMap locations={locations} />
                </Link>
              )}
            </div>
          )}
        </aside>

        {/* 40rem from lg (about 84 characters a line), between the full
            middle column (~90) and 38rem (~78); chosen by Tim from the
            prototype on 2026-12-09 (branch prototype/post-measure). */}
        <div className="max-w-[35rem] lg:max-w-[40rem] w-full mx-auto">
          {/* Below lg only: the date with the place under it on the left,
              Share (and Edit) on the right. A long place name wraps within
              the left column rather than into the buttons. Two or more
              places fold into a "Multiple locations" menu, so a long list
              doesn't push the title down the screen. */}
          <div className="lg:hidden mb-2 flex items-center justify-between gap-2">
            <div className="min-w-0 flex flex-col">
              {publishedAt && (
                <p className="text-sm text-subtle">
                  <DateTooltip date={publishedAt}>{formatDate(publishedAt)}</DateTooltip>
                </p>
              )}
              {locations.length === 1 && placeLinks}
              {locations.length > 1 && (
                <OverflowMenu
                  label="Multiple locations"
                  align="left"
                  icon={
                    <>
                      <MapPinIcon className="size-3.5 shrink-0" />
                      Multiple locations
                      <ChevronRightIcon className="size-3.5 shrink-0 transition-transform group-aria-expanded:rotate-90" />
                    </>
                  }
                  // py-1.5 around a 20px line: the same 32px tap row as a
                  // single place link.
                  triggerClassName="group flex items-center gap-1 py-1.5 text-sm text-subtle hover:text-brand-dark"
                >
                  {locationLabels.map((label, i) => (
                    <Link
                      key={i}
                      href={`/map?post=${postId}&loc=${i}`}
                      role="menuitem"
                      className="flex items-start gap-1.5 w-max max-w-[min(20rem,80vw)] rounded-lg px-3 py-2 text-sm text-subtle transition-colors hover:bg-hover hover:text-brand-dark"
                    >
                      <MapPinIcon className="size-3.5 shrink-0 mt-[0.1875rem]" />
                      <span className="break-words">{label}</span>
                    </Link>
                  ))}
                </OverflowMenu>
              )}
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

          <h1 className="text-[1.75rem] md:text-4xl font-bold leading-snug text-pretty">
            {title}
          </h1>

          <div className="mt-6">
            <PhotoLinkBridge onPhotoLinkClick={(index) => carouselRef.current?.open(index)}>
              {children}
            </PhotoLinkBridge>
          </div>

          {/* Below lg only: the small map comes after the body. */}
          {hasLocations && !isDesktop && (
            <Link aria-label={MAP_LINK_LABEL} href={`/map?post=${postId}`} className="block mt-8">
              <PostLocationMiniMap locations={locations} />
            </Link>
          )}

          <SignOff className="mt-10" />

          {/* Older/Newer straight after the sign-off and before the replies,
              so the way on is in view without scrolling past the
              conversation; the subscribe line closes the page. Chosen by
              Tim from the prototype on 2026-12-08 (prototype/post-ending). */}
          {adjacentPosts}

          <Comments
            postId={postId}
            comments={comments}
            isAuthor={isAuthor}
            isPublished={isPublished}
          />

          {/* Shown to the author too, so the page Tim checks is the page
              readers get. */}
          <p className="mt-8 text-center text-sm text-subtle text-balance">
            Don&apos;t want to miss a post?{" "}
            <Link href="/subscriptions" className="font-semibold text-brand hover:text-brand-dark">
              Subscribe
            </Link>{" "}
            to get new posts by email.
          </p>
        </div>

        <div className="hidden lg:flex lg:flex-col lg:gap-2 lg:pt-2">
          {publishedAt && (
            <p className="text-sm text-subtle whitespace-nowrap text-center mb-1">
              <DateTooltip date={publishedAt} align="center">
                {formatDate(publishedAt)}
              </DateTooltip>
            </p>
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
