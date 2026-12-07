---
name: Tim goes to Japan
description: A private travel blog from Nagasaki, Japan, for friends and family.
colors:
  brand: "#2e6fde"
  brand-dark: "#2456b0"
  brand-tint: "#eaf2fe"
  brand-tint-hover: "#d7e7fd"
  ink: "#1b2430"
  subtle: "#5b6b7c"
  line: "#e1e8f0"
  shell: "#f4f7fb"
  hover: "#e8edf3"
  surface: "#ffffff"
  mint: "#8fd9c4"
  mint-ink: "#0d6b53"
  coral: "#ff9f80"
  butter: "#ffd873"
  danger: "#dc2626"
typography:
  display:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 800
    lineHeight: 1.25
  headline:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 800
    lineHeight: 1.25
  title:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    lineHeight: 1.375
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.43
  caption:
    fontFamily: "Geist, ui-sans-serif, system-ui, sans-serif"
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
    backgroundColor: "{colors.mint}"
    textColor: "{colors.mint-ink}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
---

<!-- BASELINE: records the look as of v1.22.10 (Dec 2026), before the impeccable redesign. The palette and font here are placeholders and are expected to be replaced; treat this file as the "before" picture, not as a system to extend. -->

# Design System: Tim goes to Japan

## Overview

**Creative North Star: "The Placeholder Starter"**

The current look is a clean, competent default rather than a chosen identity. It is a mobile-first, photo-led blog built on Tailwind's defaults. There is a single bright blue accent on cool grey-white, Geist set in heavy weights, white cards with thin borders on a pale canvas, and pill-shaped buttons. The only motif tied to the subject is the small torii icon in the nav. Nothing else in the type, colour or form says Japan, Nagasaki or a personal journal.

It works well as a structure. Navigation is familiar, touch targets are generous, motion is restrained and respects reduced-motion, and photos get the space they need. Where it falls short is character. Every surface reads as "modern web app", the same voice as a SaaS dashboard, which sits against PRODUCT.md's "personal, not a product" and "letters home" positioning.

The globals.css comments mark this palette as "placeholder values, swapped for final brand colors later".

**Key Characteristics:**
- One saturated blue accent on cool, blue-tinted neutrals
- Geist sans everywhere, leaning on bold and extrabold for hierarchy
- White bordered cards (16px corners) on a pale blue-grey canvas
- Pill buttons; 12px-cornered inputs, thumbnails and banners
- Flat surfaces; shadows only on overlays and floating controls
- Photos as full-bleed heroes with a dark bottom gradient and white text

## Colors

Cool and bright: one clear blue does almost all the work, over neutrals tinted toward that blue.

### Primary
- **Clear Signal Blue** (brand): links, primary buttons, active nav, focus borders, the torii mark. The most-used colour on the site by far (about 120 uses).
- **Deep Signal Blue** (brand-dark): hover/pressed state of the blue, and text on blue tints.
- **Blue Mist** (brand-tint) and **Blue Mist Pressed** (brand-tint-hover): ghost-button fills and soft highlighted backgrounds.

### Secondary
- **Pale Mint** (mint) with **Pine Ink** (mint-ink): success. Used for "Published" status pills, "Saved." confirmations and active subscriptions, always as a 30% tint with the dark ink on top.

### Tertiary
- **Soft Coral** (coral): draft status pill (20% tint, with a one-off darker coral for text).
- **Butter** (butter): preview/notice banners on unpublished posts and galleries (40% tint with a one-off dark amber text).
- Mint, coral, butter and a light blue also make up the four placeholder gradients shown when a post has no photo.

### Neutral
- **Night Ink** (ink): body text and headings.
- **Slate** (subtle): secondary text: dates, locations, meta, inactive nav. Heavily used (about 106 uses).
- **Frost Line** (line): every card border, divider and input border.
- **Cool Paper** (shell): page canvas, so white cards have something to sit on.
- **Frost Hover** (hover): hover fill for cards, nav items and list rows.
- **White** (surface): cards, nav bar, inputs.
- **Alarm Red** (danger): errors, as a hard-coded hex rather than a token.

### Named Rules
**The One Blue Rule.** Every interactive affordance is blue. Pastel accents only ever mean status, never action.

## Typography

**Display Font:** Geist (with system sans fallback)
**Body Font:** Geist
**Label/Mono Font:** Geist Mono is loaded (not preloaded) but barely used.

**Character:** A neutral, engineered grotesk carried entirely by weight. Hierarchy comes from bold and extrabold rather than size or family contrast, which gives the site an app-like, slightly shouty voice for a personal journal.

### Hierarchy
- **Display** (800, 1.25rem on mobile to 1.875rem on desktop, 1.25): featured-post title on the timeline, with `text-balance`; over photos it gets a double drop shadow.
- **Headline** (800, 1.5rem, 1.25): page titles; Markdown h1–h3 in posts are 800 at 1.5/1.3/1.1em.
- **Title** (700, 17px, 1.375): post titles in timeline cards, button text, nav brand (18px).
- **Body** (400, 17px, 1.6): post bodies and general text. Post bodies use the `.markdown-body` rules in globals.css (1.1em paragraph spacing, disc/decimal lists, blue underlined bold links).
- **Label** (600–700, 0.875rem): dates, locations, form labels, nav links. The single most common size (about 100 uses).
- **Caption** (700, 0.75rem, sometimes 10–11px): badges, counts, status pills.

### Named Rules
**The Weight-Is-Hierarchy Rule.** Sizes barely change between levels; weight does the work. Two-thirds of all text styling is `font-bold` or heavier.

## Layout

A single centred container (72rem max) with 16px side gutters on mobile and 24px from 768px up. Pages breathe vertically (24px, or 40px on desktop). Reading surfaces narrow to between 42rem and 48rem.

The timeline is one featured post (a full-width photo hero, 224px tall on mobile and 320px on desktop, or a text card when there's no photo), followed by a list of horizontal cards: 68px square thumbnail, title, date and location. The list is one column, then two columns from 1024px, with a 12px gap.

Navigation collapses to a hamburger below 1024px. Breakpoints are Tailwind's defaults (md 768px, lg 1024px). Body text is a fixed 17px.

## Elevation & Depth

Flat by default. Depth comes from tonal layering: white cards on Cool Paper, separated by a 1px Frost Line border, with a hover fill instead of a lift. Shadows appear only where something floats above the page.

### Shadow Vocabulary
- **Overlay** (`shadow-md` / `shadow-lg`): the mobile nav drop-down, popovers and menus, the floating new-post button.
- **Photo text** (`drop-shadow(0 1px 2px rgba(0,0,0,.8)) drop-shadow(0 2px 8px rgba(0,0,0,.6))`): keeps white titles readable over photos.
- **Active tab underline** (`inset 0 -3px 0 var(--color-brand)`): a 3px blue bar under the selected tab.

### Named Rules
**The Flat-Until-Floating Rule.** Surfaces in the page flow never cast shadows; only overlays do.

## Shapes

Soft and rounded throughout, with no sharp corners anywhere:
- fully round (9999px): buttons and pills, the most common radius
- 16px: cards and the hero
- 12px: inputs, thumbnails and banners
- 8px: nav items and small controls

Borders are 1px Frost Line on cards and 2px on inputs. Photos are clipped to their container's radius.

## Components

### Buttons
Friendly and chunky: a bold label in a full pill.
- **Shape:** fully round (9999px).
- **Primary:** Clear Signal Blue fill with white bold text, 12px × 24px padding (8px × 16px for the small size); icons 18px (16px small).
- **Hover / Focus:** fill darkens to Deep Signal Blue through a colour transition. Disabled fades to 50% opacity with a not-allowed cursor.
- **Ghost:** Blue Mist fill with Deep Signal Blue text, darkening to Blue Mist Pressed on hover.
- Links styled as buttons share `buttonClasses()` rather than wrapping a `<button>` around a link.

### Chips (status pills)
- **Style:** fully round, a 30% mint or 20% coral tint, dark ink text, 12px bold.
- **State:** Published (mint), Draft (coral), Active subscription (mint).

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** white on Cool Paper.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px Frost Line.
- **Internal Padding:** 8px for timeline list cards, 20–28px for text cards.
- **Hover:** fill shifts to Frost Hover; the whole card is the link.

### Inputs / Fields
- **Style:** white, a 2px Frost Line border, 12px corners, 8px × 16px padding, a label above in 0.875rem semibold.
- **Focus:** the border turns Clear Signal Blue; the browser's default focus outline is removed.

### Navigation
A sticky white bar with a bottom border: torii mark and "Tim goes to Japan" in 18px extrabold on the left; nav links in 0.875rem bold Slate text, turning blue when active, with a Frost Hover pill on hover. Below 1024px the links move into a drop-down with icons and an overlay shadow.

### Photo Hero (signature)
The featured post: a full-bleed photo clipped to 16px corners, a black gradient rising from the bottom (70% to 10% to clear), and white date, location and Display title over it. A media-count badge sits in the corner. Posts without a photo get one of four pastel placeholder gradients, picked from the post ID.

## Do's and Don'ts

### Do:
- **Do** treat everything in this file as the "before" picture: compare new work against it, but don't extend it.
- **Do** keep what works structurally: familiar navigation, generous touch targets, the photo-led hero, flat surfaces, and motion that respects reduced-motion.
- **Do** keep text readable at large OS text sizes (PRODUCT.md accessibility commitment).
- **Do** keep the simple line-drawn torii mark in the nav (or something better with the same simplicity); it's the one part of this baseline Tim has chosen to keep. Its blue colour is still a placeholder.

### Don't:
- **Don't** add new uses of the placeholder blue, Geist, or the pastel accents; they are slated for replacement.
- **Don't** add one-off hex colours in components (the existing draft and notice text colours and the red error are already debt).
