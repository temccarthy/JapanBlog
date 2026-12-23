# Plan: Time on Hover for Dates

## 1. Shared component
`components/DateTooltip.tsx`, a client component. Props: `date: Date`,
`children` (the visible text), `className`. Renders a `<time dateTime=...>`
as a focusable, button-like element (`tabIndex=0`, `role="button"`-free: it
is just a described control) with an absolutely positioned tooltip showing
`formatDateTimeJapan(date)`, linked with `aria-describedby`.

- Open on `pointerenter`/`focus`; close on `pointerleave`/`blur`.
- Tap (pointer type touch) toggles; an outside `pointerdown` and Escape
  close it; touch-opened tooltips auto-close after ~3s.
- `stopPropagation` on click so a date inside any clickable parent never
  navigates.
- Needs a check that the tooltip isn't clipped by `overflow-hidden`
  ancestors and stays on screen at phone width (flip/align by position).
- Match the existing tooltip/popover styling in the design tokens; no new
  dependency.

## 2. Wiring
- `LeadPost.tsx`: replace the `formatDate` span with `DateTooltip`. Not in
  the link, so no click conflict.
- `posts/[id]/page.tsx` -> `PostContent`, `galleries/[id]/page.tsx` ->
  `GalleryContent`: stop passing `publishedAtLabel` (string). Pass
  `publishedAt: Date | null` and render `DateTooltip` with `formatDate` at
  the three places the label is used (PostContent has two, desktop and
  mobile layouts).
- `Comments.tsx`: replace the `<time title=...>` with `DateTooltip`
  wrapping `formatRelative`; keep `suppressHydrationWarning`.

## 3. Testing
Targeted per the constitution: no unit test (no logic beyond existing
`formatDateTimeJapan`). Verify manually on the E2E dev server at phone and
desktop widths: hover, tap, tap-away, keyboard, and that cards still link.
Lint and tsc.

## 4. Versioning
Minor bump (new feature) to 2.2.0.
