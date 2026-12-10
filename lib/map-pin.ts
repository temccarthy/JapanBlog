// The pin for one place on any map (the Map page, a post's small map and
// the location picker, which also draws past places in indigo). Numbered cluster circles stay indigo; see
// MapView.tsx.

// Shu, the vermilion of a torii. Chosen by Tim from side-by-side map
// screenshots on 2026-12-08 (over indigo, kaki, matcha and yamabuki).
export const PIN_COLOUR = "#c53d2b";

// A teardrop with a thin white edge and a white centre dot, 28 × 38, tip at the
// bottom centre (pass anchor: "bottom" to the Marker). `colour` must be a
// literal colour, not a var(): it lands in an SVG fill attribute.
export function createPinElement(colour: string = PIN_COLOUR): HTMLElement {
  const el = document.createElement("div");
  el.innerHTML = `<svg width="28" height="38" viewBox="0 0 28 38" aria-hidden="true" style="display:block;filter:drop-shadow(0 1px 2px rgb(0 0 0 / 0.35))"><path d="M14 37C14 37 2 23.5 2 14a12 12 0 0 1 24 0c0 9.5-12 23-12 23Z" fill="${colour}" stroke="#fff" stroke-width="1.25"/><circle cx="14" cy="14" r="4.5" fill="#fff"/></svg>`;
  return el;
}
