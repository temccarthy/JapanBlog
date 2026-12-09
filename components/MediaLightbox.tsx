"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { placeholderGradientFor } from "@/lib/placeholderGradient";
import SwipeableStage, { type SwipeableStageHandle } from "@/components/SwipeableStage";
import VideoSlide, { type VideoSlideHandle } from "@/components/VideoSlide";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  VolumeOffIcon,
} from "@/components/icons";
import { cn } from "@/lib/cn";
import { hasUnmutedThisVisit } from "@/lib/video-sound";
import type { MediaItem } from "@/lib/media";

const ZOOM_SCALE = 2.5;

export default function MediaLightbox({
  media,
  initialIndex,
  onClose,
}: {
  media: MediaItem[];
  initialIndex: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  // Raw px translate applied on top of the scale, so a dragged finger
  // tracks 1:1 with the image regardless of zoom level (translate() in
  // `translate(...) scale(...)` composes in the outer, unscaled pixel
  // space — see the transform on the zoomed div below).
  const [pan, setPan] = useState({ x: 0, y: 0 });
  // True only while a finger is actively dragging the zoomed image —
  // gates the CSS transition below off during a live drag (so the image
  // tracks the finger 1:1 instead of animating toward each intermediate
  // point and lagging behind), the same way SwipeableStage's own
  // `dragging` flag disables its transition during a drag.
  const [isPanning, setIsPanning] = useState(false);
  // True for exactly one paint: the frame where navigate() snaps a zoomed
  // photo back to normal so the slide starts from an unzoomed frame. Easing
  // that reset out over its usual 300ms, concurrently with the stage's own
  // 450ms slide transition, was visibly racy — the two independent
  // transforms (this one's scale/translate, the stage's translateX) didn't
  // always land in sync, so the incoming photo could flash zoomed before
  // settling. Skipping the transition for that one frame removes the race
  // instead of trying to choreograph two animations to line up.
  const [suppressZoomTransition, setSuppressZoomTransition] = useState(false);
  // Photos that failed to load (most likely an external image whose source
  // is gone, 016-external-images/plan.md §6) show the placeholder gradient
  // instead of a blank/broken frame — same fallback PostImage uses inline.
  const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(() => new Set());
  // Pointer Events (not separate touch/mouse handlers) so a single finger
  // drag, a mouse drag, and a stylus drag all pan the same way — pointer
  // capture (below) keeps move/up events targeting this element even once
  // the pointer leaves it, which a plain mousemove/mouseup pair wouldn't.
  const panPointerRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
    moved: boolean;
  } | null>(null);
  // Consumed by the very next click after a mouse/pen drag pans the image,
  // so that click doesn't also toggle zoom off — a drag and a tap-to-toggle
  // are different gestures. Only used for non-touch pointers: for touch,
  // onPointerUp's preventDefault() below suppresses the browser's own
  // synthesized post-drag click outright, which is more reliable there (a
  // flag like this could otherwise misfire on a later, unrelated tap if a
  // touch browser ever skipped that synthetic click). A real mouse click
  // always fires right after mouseup on the same target, so this flag can
  // never go unconsumed and leak forward the way a touch-based one could.
  const justPannedRef = useRef(false);
  const stageRef = useRef<SwipeableStageHandle>(null);
  const videoSlideRef = useRef<VideoSlideHandle>(null);

  const activeItem = media[index];
  const isActiveVideo = activeItem?.type === "video";
  // Only meaningful for a video slide — hides the unmute control once this
  // visit already has sound on (rememberUnmuted persists it, so a later
  // fullscreen video starts unmuted with nothing to press).
  const [unmuted, setUnmuted] = useState(() => hasUnmutedThisVisit());

  function clampPan(x: number, y: number, rect: DOMRect) {
    const maxX = ((ZOOM_SCALE - 1) * rect.width) / 2;
    const maxY = ((ZOOM_SCALE - 1) * rect.height) / 2;
    return {
      x: Math.min(maxX, Math.max(-maxX, x)),
      y: Math.min(maxY, Math.max(-maxY, y)),
    };
  }

  function onZoomPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!zoomed) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    panPointerRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originPanX: pan.x,
      originPanY: pan.y,
      moved: false,
    };
  }

  function onZoomPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const start = panPointerRef.current;
    if (!zoomed || !start || start.pointerId !== e.pointerId) return;
    const dx = e.clientX - start.startX;
    const dy = e.clientY - start.startY;
    if (!start.moved && (Math.abs(dx) > 4 || Math.abs(dy) > 4)) {
      start.moved = true;
      setIsPanning(true);
    }
    if (!start.moved) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setPan(clampPan(start.originPanX + dx, start.originPanY + dy, rect));
  }

  function onZoomPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const start = panPointerRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    panPointerRef.current = null;
    setIsPanning(false);
    if (start.moved) {
      if (e.pointerType === "touch") {
        e.preventDefault();
      } else {
        justPannedRef.current = true;
      }
    }
  }

  function onZoomPointerCancel(e: React.PointerEvent<HTMLDivElement>) {
    const start = panPointerRef.current;
    if (!start || start.pointerId !== e.pointerId) return;
    panPointerRef.current = null;
    setIsPanning(false);
  }

  const canNavigate = media.length > 1;

  // Keyboard/button nav (unlike touch-swipe, which dragEnabled already
  // blocks while zoomed) stays reachable even when zoomed in — so without
  // this, the still-scaled-and-panned outgoing photo would slide across
  // the screen for the whole transition and only snap back to normal size
  // once it finished, instead of the plain, unzoomed slide a reader
  // expects. Resetting synchronously, in the same handler that starts the
  // slide, means the reset lands in the same render as the slide's first
  // frame rather than trailing it.
  function navigate(delta: -1 | 1) {
    if (zoomed) {
      setSuppressZoomTransition(true);
      setZoomed(false);
      setPan({ x: 0, y: 0 });
    }
    stageRef.current?.slideTo(delta);
  }

  // Re-enables the transition one frame after a nav-triggered snap, so the
  // NEXT tap-to-zoom (a real user gesture, not a reset) still eases in
  // normally. Deferred via rAF rather than reset inline in navigate()
  // itself — flipping it true-then-false within the same event handler
  // would batch into a single render that never actually shows the
  // no-transition frame at all.
  useEffect(() => {
    if (!suppressZoomTransition) return;
    const id = requestAnimationFrame(() => setSuppressZoomTransition(false));
    return () => cancelAnimationFrame(id);
  }, [suppressZoomTransition]);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  // A modal dialog for keyboard and screen-reader users: focus moves to
  // the visible Close button on open (each breakpoint shows its own), Tab
  // cycles inside the viewer instead of walking the hidden page behind
  // it, and closing hands focus back to whatever opened it (the photo,
  // or a photo link in the post body).
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const close = [...(rootRef.current?.querySelectorAll<HTMLElement>("[data-close]") ?? [])].find(
      (el) => el.offsetParent !== null,
    );
    close?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  function trapTab(e: KeyboardEvent) {
    const root = rootRef.current;
    if (!root) return;
    const focusable = [
      ...root.querySelectorAll<HTMLElement>("button, a[href], iframe, [tabindex]:not([tabindex='-1'])"),
    ].filter((el) => el.offsetParent !== null && !el.hasAttribute("disabled"));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (!root.contains(active)) {
      e.preventDefault();
      first.focus();
    } else if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Tab") return trapTab(e);
      if (e.key === "Escape") onClose();
      // While a video is active, left/right are YouTube's own seek
      // shortcuts (handled by the iframe itself when it has focus) — the
      // lightbox must not also treat them as slide navigation, or every
      // seek attempt would instead jump to the next/previous item.
      if (isActiveVideo) return;
      if (e.key === "ArrowLeft") navigate(-1);
      if (e.key === "ArrowRight") navigate(1);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // navigate reads `zoomed`, and this listener reads isActiveVideo —
    // re-subscribing whenever either changes keeps the closure current
    // instead of forever seeing mount-time values, which would silently
    // make Escape still work but ArrowLeft/Right never reset a zoomed
    // photo before sliding, or never respect an active video.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomed, isActiveVideo]);

  function toggleZoom(e: React.MouseEvent<HTMLDivElement>) {
    if (justPannedRef.current) {
      justPannedRef.current = false;
      return;
    }
    if (!zoomed) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      setOrigin(`${x}% ${y}%`);
    } else {
      setPan({ x: 0, y: 0 });
    }
    setZoomed((z) => !z);
  }

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      className="lightbox fixed inset-0 z-50 bg-black flex flex-col"
    >
      {canNavigate && (
        <div className="flex items-center justify-center px-4 py-3 shrink-0">
          <p className="text-white/80 text-sm font-semibold tabular-nums">
            {index + 1} / {media.length}
          </p>
        </div>
      )}

      <SwipeableStage
        className="relative flex-1"
        index={index}
        count={media.length}
        onIndexChange={(i) => {
          setZoomed(false);
          setPan({ x: 0, y: 0 });
          setIndex(i);
          setUnmuted(hasUnmutedThisVisit());
        }}
        navEnabled={canNavigate}
        // Zoom/pan is photo-only — a video slide's own dragEnabled stays
        // on regardless of `zoomed` (which a video slide never sets).
        dragEnabled={canNavigate && !zoomed}
        ref={stageRef}
        renderSlide={(i) => {
          const item = media[i];
          const isActive = i === index;

          if (item.type === "video") {
            return (
              <div key={item.id} className="relative size-full">
                <VideoSlide
                  ref={isActive ? videoSlideRef : undefined}
                  youtubeId={item.youtubeId}
                  seed={item.id}
                  active={isActive}
                  allowSound
                  interactive
                />
              </div>
            );
          }

          return (
            <div
              // key={photos[i].id}: SwipeableStage's 3 slide positions are
              // fixed divs that just get called with a different `i` as
              // `index` changes — without a key tied to the photo's own
              // identity, React reuses the same <Image> DOM node across a
              // swipe (same position, same element shape) and merely
              // patches its `src`, which can leave that Image's internal
              // load/placeholder state stuck mid-transition from whatever
              // photo was there before (visible as the previous photo
              // staying on screen, still "loading", after swiping past
              // it). The key forces a clean remount per photo instead.
              key={item.id}
              // select-none: without it, a mouse drag here selects the
              // surrounding page text/elements (the browser's default
              // click-drag text-selection gesture) instead of just panning
              // — visible as a blue highlight trailing the cursor.
              className="relative size-full select-none"
              style={{
                cursor:
                  isActive && zoomed
                    ? isPanning
                      ? "grabbing"
                      : "grab"
                    : "zoom-in",
              }}
              onClick={isActive ? toggleZoom : undefined}
              onPointerDown={isActive ? onZoomPointerDown : undefined}
              onPointerMove={isActive ? onZoomPointerMove : undefined}
              onPointerUp={isActive ? onZoomPointerUp : undefined}
              onPointerCancel={isActive ? onZoomPointerCancel : undefined}
            >
              <div
                // touch-none while zoomed: without it, a finger drag here
                // also triggers the browser's own scroll/rubber-band
                // handling (touch-action: pan-x pan-y by default), which
                // fights the manual pan tracked in JS below.
                //
                // No transition while actively panning — animating each
                // intermediate setPan toward its target makes the image
                // visibly lag a beat behind the finger instead of tracking
                // it 1:1. Also none for the one frame navigate() uses to
                // snap a zoomed photo back before a slide (see
                // suppressZoomTransition above). The transition still
                // applies to an ordinary tap-to-zoom-out, which should ease.
                className={cn(
                  "absolute inset-0",
                  (isActive && isPanning) || suppressZoomTransition
                    ? "transition-none"
                    : "transition-transform duration-300 ease-out motion-reduce:transition-none",
                  isActive && zoomed && "touch-none",
                )}
                style={{
                  transform:
                    isActive && zoomed
                      ? `translate(${pan.x}px, ${pan.y}px) scale(${ZOOM_SCALE})`
                      : "scale(1)",
                  transformOrigin: isActive ? origin : "50% 50%",
                }}
              >
                {failedIds.has(item.id) ? (
                  <div
                    className={`absolute inset-0 bg-gradient-to-br ${placeholderGradientFor(item.id)}`}
                  />
                ) : (
                  <Image
                    src={item.blobUrl}
                    alt=""
                    fill
                    sizes="100vw"
                    className="object-contain"
                    unoptimized
                    // An <img> is natively draggable by default — without
                    // this, a mouse drag here starts the browser's own
                    // image-drag-out gesture (the "drag to save/paste this
                    // picture" ghost-image cursor) instead of reaching our
                    // pointermove pan handler above.
                    draggable={false}
                    onError={() => setFailedIds((prev) => new Set(prev).add(item.id))}
                  />
                )}
              </div>
            </div>
          );
        }}
      />

      {isActiveVideo && !unmuted && (
        // Ours rather than the embed's own mute toggle — spec §5 asks for
        // a clearly visible, touch-sized control, and the embed's own is a
        // small desktop-shaped affordance. Same visual language as the
        // close button below.
        <button
          type="button"
          onClick={() => {
            videoSlideRef.current?.unmute();
            setUnmuted(true);
          }}
          aria-label="Turn on sound"
          className="absolute right-2 md:right-4 top-4 size-11 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white flex items-center justify-center"
        >
          <VolumeOffIcon className="size-5" />
        </button>
      )}

      {canNavigate && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(-1);
            }}
            aria-label="Previous"
            className="absolute left-2 md:left-4 top-1/2 -translate-y-1/2 size-11 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white flex items-center justify-center"
          >
            <ChevronLeftIcon className="size-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(1);
            }}
            aria-label="Next"
            className="absolute right-2 md:right-4 top-1/2 -translate-y-1/2 size-11 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white flex items-center justify-center"
          >
            <ChevronRightIcon className="size-5" />
          </button>
        </>
      )}

      {/* Top-left corner on desktop, where a mouse-driven UI expects a close
          control — a small icon button is fine there since it's reached by
          pointer, not a thumb stretch. */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        data-close
        className="hidden md:flex absolute left-4 top-4 size-11 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white items-center justify-center"
      >
        <CloseIcon className="size-5" />
      </button>

      {/* Bottom, not a top corner, and labeled, not just an icon: a
          reachable-by-thumb, self-explanatory close button beats a small X
          a reader has to notice and stretch for — the goal is a reader
          unfamiliar with photo viewers still finds their way out
          immediately. safe-area-inset-bottom keeps it clear of iOS's home
          indicator. Desktop gets its own top-left icon button above instead
          (mouse-driven UI expects the corner, not a thumb-reachable bar). */}
      <div
        className="md:hidden shrink-0 px-4 pt-3 flex justify-center"
        style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
      >
        <button
          type="button"
          onClick={onClose}
          data-close
          className="w-full max-w-xs flex items-center justify-center gap-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white font-semibold py-3"
        >
          <CloseIcon className="size-5" />
          Close
        </button>
      </div>
    </div>
  );
}
