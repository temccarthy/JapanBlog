---
name: Tim goes to Japan
description: A private travel blog from Nagasaki, Japan, for friends and family.
colors:
  brand: "#2b4a78"
  brand-dark: "#233d63"
  brand-tint: "#e6ebf3"
  brand-tint-hover: "#d6dfec"
  torii: "#3a6ea5"
  ink: "#1f2328"
  subtle: "#5c5f66"
  placeholder: "#6e7076"
  line: "#e2e2de"
  shell: "#f3f3f1"
  hover: "#ececea"
  surface: "#ffffff"
  success: "#2f6b45"
  success-tint: "#e1eee4"
  draft: "#93431f"
  draft-tint: "#f6e3d6"
  notice: "#7a4e0b"
  notice-tint: "#f6ead0"
  danger: "#a8321f"
  danger-dark: "#8a2817"
  danger-tint: "#f7e1dc"
typography:
  display:
    fontFamily: "Shippori Mincho, Hiragino Mincho ProN, Yu Mincho, serif"
    fontSize: "2.25rem"
    fontWeight: 600
    lineHeight: 1.375
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Shippori Mincho, Hiragino Mincho ProN, Yu Mincho, serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1.375
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Shippori Mincho, Hiragino Mincho ProN, Yu Mincho, serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.375
    letterSpacing: "-0.03em"
  body:
    fontFamily: "Zen Kaku Gothic New, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.75
  label:
    fontFamily: "Zen Kaku Gothic New, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.43
  caption:
    fontFamily: "Zen Kaku Gothic New, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1.33
rounded:
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  full: "9999px"
spacing:
  gap: "12px"
  gutter: "16px"
  gutter-md: "24px"
  card: "20px"
  card-md: "28px"
  container: "72rem"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.surface}"
    typography: "{typography.title}"
    rounded: "{rounded.full}"
    padding: "12px 24px"
  button-primary-hover:
    backgroundColor: "{colors.brand-dark}"
  button-ghost:
    backgroundColor: "{colors.brand-tint}"
    textColor: "{colors.brand-dark}"
    typography: "{typography.title}"
    rounded: "{rounded.full}"
    padding: "12px 24px"
  button-ghost-hover:
    backgroundColor: "{colors.brand-tint-hover}"
  button-sm:
    rounded: "{rounded.full}"
    padding: "8px 16px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.2xl}"
    padding: "{spacing.card}"
  card-hover:
    backgroundColor: "{colors.hover}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "8px 16px"
  nav-link:
    textColor: "{colors.subtle}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "6px 12px"
  nav-link-active:
    textColor: "{colors.brand}"
  status-chip-published:
    backgroundColor: "{colors.success-tint}"
    textColor: "{colors.success}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
---

# Design System: Tim goes to Japan

<!-- impeccable:design-map -->
Name: Tim goes to Japan
Colors: primary: brand #2b4a78; secondary: torii #3a6ea5; tertiary: success #2f6b45; neutral: ink #1f2328; primary: brand-dark #233d63; primary: brand-tint #e6ebf3; primary: brand-tint-hover #d6dfec (+14 more in the sidecar)
Fonts: Shippori Mincho (display, headline, title); Zen Kaku Gothic New (body, label, caption)
Spacing: gap 12px, gutter 16px, gutter-md 24px, card 20px, card-md 28px, container 72rem
Radius: lg 8px, xl 12px, 2xl 16px, full 9999px
North Star: "The Harbour Journal"
Rules:
- The One Indigo Rule. Indigo means "act on this" and nothing else.
- The Not-Cream Rule. Paper stays cool and neutral.
- The Checked-Pairs Rule. Every text colour is paired with the surfaces it sits on and checked at 4.5:1 or better before it ships.
- The rem-Only Rule. Every text size is rem-based so it follows the reader's browser text-size setting; no px font sizes, ever (some readers use larger text).
- The Mincho-for-Titles Rule. Mincho sets titles and headings only (all h1–h3 by default, `font-display` for non-heading titles).
- The One-Weight Display Rule. Mincho loads one weight (600) and is tracked in 3% (Shippori is wide-set and sprawls at full width); heavier utilities on headings resolve to 600.
- The Flat-Until-Floating Rule. Surfaces in the page flow never cast shadows; only overlays do.
Elevation:
- Overlay: shadow-md
- Active tab underline: inset 0 -3px 0 var(--color-brand)
- Chosen chip: shadow-sm
Don't:
- Don't add one-off hex colours or Tailwind palette colours (red-600, blue-500) in components; use the named tokens in app/globals.css.
- Don't cut a post or gallery title to one line on phones; it's what a reader chooses by.
Do:
- Do extend this system: it is the shipped design, not a baseline.
- Do keep what works structurally: familiar navigation, generous touch targets (32px or more for anything a thumb taps often), the photo-led lead post, flat surfaces, and motion that respects reduced-motion.
- Do keep text readable at large OS text sizes (PRODUCT.md accessibility commitment).
- Do keep the simple line-drawn torii mark in the nav (or something better with the same simplicity); Tim chose to keep it through the redesign.
Full: .impeccable/design-full.md (read a section when you need its detail)
