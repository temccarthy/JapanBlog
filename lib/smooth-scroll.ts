// Animated scroll to an element with an ease-in-out (S-curve) feel, used to
// bring a #comment-{id} target into view instead of jumping to it.
//
// The target is re-measured every frame rather than once up front, so a
// photo or embed that finishes loading mid-animation (and pushes the
// element down) doesn't leave us short. Any user scroll input cancels it,
// and prefers-reduced-motion gets an instant jump.

const MIN_MS = 300;
const MAX_MS = 900;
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

export function smoothScrollToElement(el: HTMLElement) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.scrollTo(0, targetY(el));
    return;
  }

  const startY = window.scrollY;
  const duration = Math.min(MAX_MS, MIN_MS + Math.abs(targetY(el) - startY) / 8);
  const startTime = performance.now();
  let frame = 0;

  function cancel() {
    cancelAnimationFrame(frame);
    for (const type of CANCEL_EVENTS) window.removeEventListener(type, cancel);
  }
  for (const type of CANCEL_EVENTS) {
    window.addEventListener(type, cancel, { passive: true });
  }

  function step(now: number) {
    const t = Math.min(1, (now - startTime) / duration);
    window.scrollTo(0, startY + (targetY(el) - startY) * easeInOutCubic(t));
    if (t < 1) frame = requestAnimationFrame(step);
    else cancel();
  }
  frame = requestAnimationFrame(step);
}

// Scrolls to the comment named by a "#comment-{id}" hash, if it's on the page.
export function smoothScrollToCommentHash(hash: string) {
  if (!hash.startsWith("#comment-")) return;
  const el = document.getElementById(decodeURIComponent(hash.slice(1)));
  if (el) smoothScrollToElement(el);
}
