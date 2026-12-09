"use client";

import { useImperativeHandle, useRef, useState, type Ref, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/cn";

// A finger drag ignores both of these entirely and follows the touch 1:1
// in real time — they only ever apply once the finger lifts (or a button/
// key fires), to finish, cancel, or perform a slide.
//
// A released drag already has velocity, so a deceleration curve (fast
// start, easing to a stop) carries that momentum smoothly, the way iOS
// Photos/Google Photos settle a fling.
const DRAG_SETTLE_MS = 380;
const DRAG_SETTLE_EASING = "cubic-bezier(0.16, 1, 0.3, 1)";
// A button/keyboard nav starts from a dead stop, with no momentum to
// carry — the same deceleration curve applied there reads as an abrupt
// jump (it starts at full speed instantly). A gentler, slightly slower
// ease-in-out ramps up before easing back down instead.
const NAV_SLIDE_MS = 450;
const NAV_SLIDE_EASING = "cubic-bezier(0.4, 0, 0.2, 1)";
// Drag past this fraction of the stage's width commits the swipe to the
// next/previous photo; short of it, the drag springs back to center.
const COMMIT_FRACTION = 0.3;

// Under reduced motion a commit or button press snaps straight to the
// photo instead of sliding; a finger drag still follows the finger.
function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export interface SwipeableStageHandle {
  slideTo: (delta: -1 | 1) => void;
}

// A 3-slide window (previous/current/next) that a finger can drag around
// in real time, shared by MediaCarousel and MediaLightbox so the drag
// tracking and settle animation can't quietly drift apart between the
// two. Only `renderSlide` differs per caller — everything about how a
// swipe feels lives here.
export default function SwipeableStage({
  index,
  count,
  onIndexChange,
  navEnabled,
  dragEnabled,
  renderSlide,
  className,
  ref,
}: {
  index: number;
  count: number;
  onIndexChange: (index: number) => void;
  // Gates arrow-button/keyboard navigation (slideTo).
  navEnabled: boolean;
  // Gates touch-drag specifically — a superset caller (e.g. the
  // lightbox while pinch-zoomed) can allow slideTo but not dragging.
  dragEnabled: boolean;
  renderSlide: (index: number) => ReactNode;
  className?: string;
  ref?: Ref<SwipeableStageHandle>;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  // Raw px the track has moved from center — positive drags the previous
  // photo into view, negative the next one. Driven 1:1 by the finger
  // while dragging, or animated toward a full stage-width by `commit`.
  const [dragPx, setDragPx] = useState(0);
  const [dragging, setDragging] = useState(false);
  // True only while a commit/spring-back animation is in flight — used
  // to apply the CSS transition, and to block re-entrant navigation
  // until it finishes.
  const [settling, setSettling] = useState(false);
  // Which easing/duration the in-flight settle animation should use —
  // set alongside `settling` so the render below doesn't have to guess.
  const [settleKind, setSettleKind] = useState<"drag" | "nav">("nav");
  const pendingDelta = useRef<-1 | 1 | 0>(0);

  function commit(delta: -1 | 1 | 0, kind: "drag" | "nav") {
    if (prefersReducedMotion()) {
      setDragPx(0);
      if (delta !== 0) onIndexChange((index + delta + count) % count);
      return;
    }
    const width = stageRef.current?.clientWidth ?? 0;
    const target = delta === 0 ? 0 : -delta * width;
    if (target === dragPx) {
      // Nothing to animate — most commonly a tap with no drag at all
      // (dragPx was already 0, springing back to 0 is a no-op). The
      // CSS transitionend this would otherwise wait for never fires
      // when the value doesn't change, so resolve synchronously instead
      // of leaving `settling` stuck true forever, which would freeze
      // this stage's navigation entirely.
      if (delta !== 0) onIndexChange((index + delta + count) % count);
      return;
    }
    pendingDelta.current = delta;
    setSettleKind(kind);
    setSettling(true);
    setDragPx(target);
  }

  function handleTransitionEnd(e: React.TransitionEvent<HTMLDivElement>) {
    // transitionend bubbles — a descendant with its own CSS transition on
    // *any* property (e.g. MediaLightbox's pinch-zoom scale, which
    // transitions `transform` on a div nested inside a slide) fires one
    // that bubbles up through this div too. Without this guard, zooming
    // while a slide is still settling from a nav/drag gets misread as that
    // settle finishing — committing the index early and snapping the
    // in-flight slide animation to a dead stop instead of letting it ease
    // out.
    if (e.target !== e.currentTarget) return;
    const delta = pendingDelta.current;
    pendingDelta.current = 0;
    setSettling(false);
    if (delta !== 0) onIndexChange((index + delta + count) % count);
    // The freshly-committed slide is already sitting at this exact
    // position, so resetting to 0 here is invisible — no transition,
    // just a re-center around the new index.
    setDragPx(0);
  }

  useImperativeHandle(ref, () => ({
    slideTo(delta: -1 | 1) {
      if (!navEnabled || dragging) return;
      if (prefersReducedMotion()) {
        onIndexChange((index + delta + count) % count);
        return;
      }
      if (settling) {
        // A click while the previous slide is still animating cuts that
        // animation short instead of queuing behind it or letting it
        // smoothly re-target mid-flight — the previous step's index
        // change is applied instantly (no transition), synchronously via
        // flushSync so the DOM actually settles at that recentered,
        // non-transitioning frame before the new transition below starts
        // from it. Without flushSync, React would batch both updates
        // into a single render and the browser would animate straight
        // from wherever the interrupted transition currently sat to the
        // new target — the opposite of "skip it."
        const interruptedDelta = pendingDelta.current;
        pendingDelta.current = 0;
        flushSync(() => {
          setSettling(false);
          setDragPx(0);
          if (interruptedDelta !== 0) {
            onIndexChange((index + interruptedDelta + count) % count);
          }
        });
      }
      // Starts fresh from a centered, non-transitioning baseline (either
      // the ordinary at-rest state, or the one flushSync just forced
      // above) — always animating a full stage-width, so no need for
      // commit()'s target-vs-dragPx no-op check here.
      const width = stageRef.current?.clientWidth ?? 0;
      pendingDelta.current = delta;
      setSettleKind("nav");
      setSettling(true);
      setDragPx(-delta * width);
    },
  }));

  const handlers =
    dragEnabled && !settling
      ? {
          onTouchStart(e: React.TouchEvent) {
            touchStartX.current = e.touches[0].clientX;
            setDragging(true);
          },
          onTouchMove(e: React.TouchEvent) {
            if (touchStartX.current === null) return;
            setDragPx(e.touches[0].clientX - touchStartX.current);
          },
          onTouchEnd() {
            if (touchStartX.current === null) return;
            touchStartX.current = null;
            setDragging(false);
            const width = stageRef.current?.clientWidth ?? 0;
            const pastThreshold = Math.abs(dragPx) > width * COMMIT_FRACTION;
            commit(pastThreshold ? (dragPx > 0 ? -1 : 1) : 0, "drag");
          },
        }
      : {};

  return (
    <div ref={stageRef} className={cn("overflow-hidden", className)} {...handlers}>
      <div
        className="flex h-full"
        style={{
          width: "300%",
          transform: `translateX(calc(-100%/3 + ${dragPx}px))`,
          transition:
            settling && !dragging
              ? settleKind === "drag"
                ? `transform ${DRAG_SETTLE_MS}ms ${DRAG_SETTLE_EASING}`
                : `transform ${NAV_SLIDE_MS}ms ${NAV_SLIDE_EASING}`
              : "none",
        }}
        onTransitionEnd={handleTransitionEnd}
      >
        <div className="h-full shrink-0" style={{ width: "33.3333%" }}>
          {count > 1 ? renderSlide((index - 1 + count) % count) : null}
        </div>
        <div className="h-full shrink-0" style={{ width: "33.3333%" }}>
          {renderSlide(index)}
        </div>
        <div className="h-full shrink-0" style={{ width: "33.3333%" }}>
          {count > 1 ? renderSlide((index + 1) % count) : null}
        </div>
      </div>
    </div>
  );
}
