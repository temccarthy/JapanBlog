import { useRef } from "react";

const SWIPE_THRESHOLD_PX = 40;

// A left/right swipe that calls `onNavigate(-1 | 1)` past the threshold —
// shared by PhotoCarousel and PhotoLightbox so the threshold (and the
// touch-tracking logic itself) can't quietly drift apart between the two.
export function useSwipeNav(onNavigate: (delta: -1 | 1) => void, enabled: boolean) {
  const touchStartX = useRef<number | null>(null);

  if (!enabled) return {};

  return {
    onTouchStart(e: React.TouchEvent) {
      touchStartX.current = e.touches[0].clientX;
    },
    onTouchEnd(e: React.TouchEvent) {
      if (touchStartX.current === null) return;
      const delta = e.changedTouches[0].clientX - touchStartX.current;
      touchStartX.current = null;
      if (Math.abs(delta) < SWIPE_THRESHOLD_PX) return;
      onNavigate(delta > 0 ? -1 : 1);
    },
  };
}
