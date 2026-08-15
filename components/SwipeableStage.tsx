"use client";

import { useImperativeHandle, useRef, useState, type Ref, type ReactNode } from "react";
import { cn } from "@/lib/cn";

// Fixed-duration slide used for any programmatic navigation (arrow
// buttons, keyboard) on both mobile and desktop. A finger drag ignores
// this entirely and follows the touch 1:1 in real time; this duration
// only kicks in once the finger lifts, to finish or cancel the swipe
// already in motion.
const SLIDE_MS = 300;
// Drag past this fraction of the stage's width commits the swipe to the
// next/previous photo; short of it, the drag springs back to center.
const COMMIT_FRACTION = 0.3;

export interface SwipeableStageHandle {
  slideTo: (delta: -1 | 1) => void;
}

// A 3-slide window (previous/current/next) that a finger can drag around
// in real time, shared by PhotoCarousel and PhotoLightbox so the drag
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
  const pendingDelta = useRef<-1 | 1 | 0>(0);

  function commit(delta: -1 | 1 | 0) {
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
    setSettling(true);
    setDragPx(target);
  }

  function handleTransitionEnd() {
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
      if (!navEnabled || dragging || settling) return;
      commit(delta);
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
            commit(pastThreshold ? (dragPx > 0 ? -1 : 1) : 0);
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
            settling && !dragging ? `transform ${SLIDE_MS}ms ease-out` : "none",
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
