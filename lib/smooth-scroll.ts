// Animated scroll to an element with an ease-in-out (S-curve) feel, used to
// bring a #comment-{id} target into view instead of jumping to it.
//
// The target is re-measured every frame rather than once up front, so a
// photo or embed that finishes loading mid-animation (and pushes the
// element down) doesn't leave us short. Any user scroll input cancels it,
// and prefers-reduced-motion gets an instant jump.

const MIN_MS = 500;
const MAX_MS = 1400;
// Pixels per extra millisecond of duration, between MIN_MS and MAX_MS.
const PX_PER_MS = 5;
// A beat after the page has finished appearing, so the reader sees where
// they landed before it starts moving.
const SETTLE_MS = 250;
const CANCEL_EVENTS = ["wheel", "touchstart", "keydown", "mousedown"] as const;

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

// Honors the element's scroll-margin-top (e.g. scroll-mt-20, which keeps it
// clear of the sticky header) the same way native scrollIntoView does.
function targetY(el: HTMLElement) {
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const y = el.getBoundingClientRect().top + window.scrollY - margin;
  const maxY = document.documentElement.scrollHeight - window.innerHeight;
  return Math.max(0, Math.min(y, maxY));
}

// Resolves once any entrance animation on the element's page wrapper (the
// post page's .page-fade-in, globals.css) has finished, so the scroll
// doesn't start while the page is still fading in over the loading
// skeleton. Resolves at once if there's nothing animating.
function pageAppeared(el: HTMLElement): Promise<unknown> {
  const wrapper = el.closest<HTMLElement>(".page-fade-in");
  if (!wrapper) return Promise.resolve();
  return Promise.all(wrapper.getAnimations().map((a) => a.finished)).catch(() => {});
}

export function smoothScrollToElement(el: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.scrollTo(0, targetY(el));
    return;
  }

  let cancelled = false;
  let frame = 0;
  let settleTimer: ReturnType<typeof setTimeout> | undefined;

  // Listening from the start, not just once moving: scrolling yourself
  // during the fade-in or settle pause also calls the whole thing off.
  function cancel() {
    cancelled = true;
    clearTimeout(settleTimer);
    cancelAnimationFrame(frame);
    for (const type of CANCEL_EVENTS) window.removeEventListener(type, cancel);
  }
  for (const type of CANCEL_EVENTS) {
    window.addEventListener(type, cancel, { passive: true });
  }

  function run() {
    if (cancelled || !el.isConnected) return cancel();
    const startY = window.scrollY;
    const distance = Math.abs(targetY(el) - startY);
    const duration = Math.min(MAX_MS, MIN_MS + distance / PX_PER_MS);
    const startTime = performance.now();

    function step(now: number) {
      const t = Math.min(1, (now - startTime) / duration);
      window.scrollTo(0, startY + (targetY(el) - startY) * easeInOutCubic(t));
      if (t < 1) frame = requestAnimationFrame(step);
      else cancel();
    }
    frame = requestAnimationFrame(step);
  }

  void pageAppeared(el).then(() => {
    if (!cancelled) settleTimer = setTimeout(run, SETTLE_MS);
  });
}

// Scrolls to the comment named by a "#comment-{id}" hash, if it's on the page.
export function smoothScrollToCommentHash(hash: string) {
  if (!hash.startsWith("#comment-")) return;
  const el = document.getElementById(decodeURIComponent(hash.slice(1)));
  if (el) smoothScrollToElement(el);
}
