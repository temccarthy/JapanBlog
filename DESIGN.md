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

<!-- BASELINE: records the look as of v1.22.10 (Dec 2026), before the impeccable redesign. Replaced so far, by Tim's choice: typography (v1.23.0) and colour (v1.24.0, "Indigo harbour" with a hanada torii and cool paper). Layout, shapes and components below are still the baseline and may change. -->

# Design System: Tim goes to Japan

## Overview

**Creative North Star: "The Placeholder Starter"**

The current look is a clean, competent default rather than a chosen identity. It is a mobile-first, photo-led blog built on Tailwind's defaults. There is a single bright blue accent on cool grey-white, Geist set in heavy weights, white cards with thin borders on a pale canvas, and pill-shaped buttons. The only motif tied to the subject is the small torii icon in the nav. Nothing else in the type, colour or form says Japan, Nagasaki or a personal journal.

It works well as a structure. Navigation is familiar, touch targets are generous, motion is restrained and respects reduced-motion, and photos get the space they need. Where it falls short is character. Every surface reads as "modern web app", the same voice as a SaaS dashboard, which sits against PRODUCT.md's "personal, not a product" and "letters home" positioning.

The globals.css comments mark this palette as "placeholder values, swapped for final brand colors later".

**Key Characteristics:**
- Indigo for every action on cool neutral paper; a hanada torii (since v1.24.0)
- Shippori Mincho titles over a Zen Kaku Gothic reading face (since v1.23.0)
- White bordered cards (16px corners) on a pale blue-grey canvas
- Pill buttons; 12px-cornered inputs, thumbnails and banners
- Flat surfaces; shadows only on overlays and floating controls
- A lead post with its photo above or beside the title (never under it), then month-grouped cards

## Colors

"Indigo harbour": calm, modern Japan. Cool neutral paper, sumi-ink text, one indigo for everything you can click, and a lighter hanada blue for the torii mark. Chosen by Tim from side-by-side proofs, Dec 2026.

### Primary
- **Ai, indigo** (brand): every link, button, active nav item and focus ring. The only colour that means "you can act on this".
- **Deep indigo** (brand-dark): hover/pressed, and text on indigo tints.
- **Indigo mist** (brand-tint) and **Indigo mist pressed** (brand-tint-hover): ghost-button fills, selected states, text selection.

### Secondary
- **Hanada, light indigo** (torii): the torii mark only, in the nav, favicon and the login/subscription headers. Lighter than the actions so the mark never reads as a button.

### Tertiary
- Status, always as solid ink-on-tint pairs (no alpha): **Pine** on pale green (success: Published, Saved, active subscription); **Persimmon** on pale peach (draft); **Ochre** on pale straw (preview notices); **Vermilion red** (danger: errors and delete, with a darker hover and a pale tint for error fields).
- Map pins are **shu**, the vermilion of a torii (#c53d2b): a teardrop with a thin (1.25px) white edge and a white centre dot, on the Map page, a post's small map and the location picker. The one warm accent, marking places; the sea and land are blue and green, so it stands out on both. Numbered cluster circles stay indigo. Chosen by Tim from side-by-side map screenshots, Dec 2026 (over indigo, kaki, matcha and yamabuki).
- Placeholder tiles for posts without photos use four soft gradients drawn from the palette (indigo, matcha, kinari, persimmon).

### Neutral
- **Sumi** (ink): body text and headings.
- **Slate** (subtle): dates, places, meta, inactive nav.
- **Placeholder grey** (placeholder): input placeholders, 4.95:1 on white.
- **Paper** (shell, also the page background): a cool off-white, deliberately not cream.
- **White** (surface): cards, nav, inputs, menus.
- **Rule** (line): borders and dividers. **Hover** (hover): hover fill for cards, rows and nav items.

### Named Rules
**The One Indigo Rule.** Indigo means "act on this" and nothing else. Status colours never appear on controls, and the torii's hanada is never used for actions.
**The Not-Cream Rule.** Paper stays cool and neutral. A warm cream canvas plus the Mincho titles reads as a stock AI aesthetic (the detector's cream-palette rule), so warmth comes from photos and the map pins, not the background.
**The Checked-Pairs Rule.** Every text colour is paired with the surfaces it sits on and checked at 4.5:1 or better before it ships. Status colours are solid tints, never alpha, so contrast can't drift with what's behind them.

## Typography

**Display Font:** Shippori Mincho 600, tracked -0.03em (with Hiragino Mincho / Yu Mincho, then serif)
**Body Font:** Zen Kaku Gothic New 400/500/700 (with system sans)
**Label/Mono Font:** labels use the body face; code uses the system monospace.

**Character:** Calm, modern Japan. A Japanese-designed mincho (serif) for every title and heading gives the site a quiet, printed-letter voice; a Japanese gothic carries the reading and the interface. Both include Japanese glyphs, so place names like 長崎 sit in the same faces as the English around them. Chosen by Tim from a side-by-side proof, Dec 2026.

### Hierarchy
- **Display** (600, 1.75rem on phones to 2.25rem from 768px, 1.375): post, gallery and lead-post titles, with `text-balance`.
- **Headline** (600): page titles. In-post Markdown h1/h2/h3 are 1.4em/1.25em/1.1em of the 1.0625rem body, so the post title always outranks them.
- **Title** (600, 1.125rem, 1.375): gallery card titles and Older/Newer cards (1rem and 3 lines on phones, where the two cards share a row); wraps to 2 lines (`line-clamp-2`, `text-pretty`). Post cards in the month list are the exception: one line, truncated, so a long title never makes the card taller. The nav wordmark is the title face at 1.25rem.
- **Body** (400, 1.0625rem, 1.75): post bodies and comment bodies alike (`text-body` utility). The post column fills the middle column from 1024px (42rem at most, about 85 characters a line in this face), so it lines up with the full-width media viewer above it; below 1024px it is 35rem and centred. The body, Older/Newer cards and comments all share its edges. `text-wrap: pretty` on paragraphs.
- **Label** (500–700, 0.875rem): dates, places, form labels, nav links, comment meta and Reply.
- **Caption** (700, 0.75rem): badges and pills. Nothing reader-facing goes below 0.75rem.

### Named Rules
**The rem-Only Rule.** Every text size is rem-based so it follows the reader's browser text-size setting; no px font sizes, ever (some readers use larger text).
**The Mincho-for-Titles Rule.** Mincho sets titles and headings only (all h1–h3 by default, `font-display` for non-heading titles). Everything a reader reads at length or taps is in the gothic.
**The One-Weight Display Rule.** Mincho loads one weight (600) and is tracked in 3% (Shippori is wide-set and sprawls at full width); heavier utilities on headings resolve to 600. Hierarchy comes from size steps of at least 1.25×, not extra weight.

## Layout

A single centred container (72rem max) with 16px side gutters on mobile and 24px from 768px up. Pages breathe vertically (24px, or 40px on desktop). Reading surfaces narrow to between 42rem and 48rem.

The home page opens with the newest post as a lead: a 3:2 photo with the date and short place, title, opening lines and a "Read the post" button beside it (photo about 57% wide, text on the right) from 1024px, stacked on phones. A post with no photo shows its text only. Below, a "Posts" heading (the same wording oldest first and in search) with a Newest / Oldest switch (a grey track with the chosen order on a white chip, kept neutral so it never competes with the blue button above; the galleries page uses the same switch), then the rest grouped under month headings (title face, Slate, 1.125rem). Month cards run one column, then two from 1024px, in reading order with a 12px gap. Search results are a flat list without the lead or month headings.

There are no page numbers: the home list, search results and the galleries grid load more as the reader nears the bottom. Under the list, centred and 32px below it, is a quiet "Load more posts" ("Load more galleries") text link, the keyboard path and fallback, which shows "Loading…" in Slate while a batch is on its way. If a batch fails, it reads "Couldn't load more posts." in Slate with a "Try again" link, and nothing loads by itself until that is pressed. When everything is shown, the End Seal (below) takes its place, 48px below the list.

Navigation collapses to a hamburger below 1024px. Breakpoints are Tailwind's defaults (md 768px, lg 1024px). Body text is a fixed 17px.

## Elevation & Depth

Flat by default. Depth comes from tonal layering: white cards on Paper, separated by a 1px Rule border, with a hover fill instead of a lift. Shadows appear only where something floats above the page.

### Shadow Vocabulary
- **Overlay** (`shadow-md` / `shadow-lg`): the mobile nav drop-down, popovers and menus, the floating new-post button.
- **Active tab underline** (`inset 0 -3px 0 var(--color-brand)`): a 3px blue bar under the selected tab.

### Named Rules
**The Flat-Until-Floating Rule.** Surfaces in the page flow never cast shadows; only overlays do.

## Shapes

Soft and rounded throughout, with no sharp corners anywhere:
- fully round (9999px): buttons and pills, the most common radius
- 16px: cards and the lead photo
- 12px: inputs, thumbnails and banners
- 8px: nav items and small controls

Borders are 1px Rule on cards and 2px on inputs. Photos are clipped to their container's radius.

## Components

### Buttons
Friendly and chunky: a bold label in a full pill.
- **Shape:** fully round (9999px).
- **Primary:** Indigo fill with white bold text, 12px × 24px padding (8px × 16px for the small size); icons 18px (16px small).
- **Hover / Focus:** fill darkens to Deep indigo through a colour transition. Disabled fades to 50% opacity with a not-allowed cursor.
- **Ghost:** Indigo mist fill with Deep indigo text, darkening to Indigo mist pressed on hover.
- Links styled as buttons share `buttonClasses()` rather than wrapping a `<button>` around a link.

### Chips (status pills)
- **Style:** fully round, a solid status tint with its matching ink, 12px bold.
- **State:** Published (pine on pale green), Draft (persimmon on pale peach), Active subscription (pine on pale green).

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** white on Paper.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** 1px Rule.
- **Internal Padding:** 10px for post list cards, 20–28px for text cards.
- **Hover:** fill shifts to Hover; the whole card is the link.

### Inputs / Fields
- **Style:** white, a 2px Rule border, 12px corners, 8px × 16px padding, a label above in 0.875rem semibold. The reply form is the exception: its labels are visually hidden and a placeholder carries the prompt.
- **Focus:** the border turns indigo; the browser's default focus outline is removed.

### Navigation
A sticky white bar with a bottom border: torii mark and "Tim goes to Japan" in the Mincho title face (1.25rem) on the left, the torii in hanada. On the right the pages (Home, Galleries, Map, Subscribe, About) are words in 0.875rem bold Slate text, turning blue when active, with a Frost Hover pill on hover. After them come the tools, as icons: search, the notification bell (author only) and an account button. Search opens a rounded field in a row under the bar, which stays open while a search is active and carries a clear button; the account button opens a small menu with Admin (author only) and Log out. Below 1024px the pages move into a drop-down with icons and an overlay shadow, with the search icon beside the menu button and Admin and Log out at the end of the list; the drop-down closes on an outside tap or Escape.

### Lead Post (signature)
The newest post: a 3:2 photo clipped to 16px corners, then a slate dateline (date and short place), the Display title in ink, three lines of its opening in Slate and a small primary "Read the post" button. The title never sits on the photo, so there is no gradient or text shadow. A post without a photo shows its text only, with no placeholder.

### Post Card
A whole-card link in the month list: a 60px square thumbnail (omitted for a post with no media), the title in the Mincho title face on one line (truncated), then the date, then the short place on its own full-width line, both Slate. Search results add the match excerpt. No opening lines. No media-count badge.

### Load More Link
A `<button>` styled as a text link: 0.875rem semibold Indigo, underlined on hover, no fill or pill. It is a quiet way on, not an action that competes with the lead post's button. "Try again" after a failed batch looks the same.

### End Seal
The end of every list: 終 ("end") in the Mincho face (600, 1.375rem), Indigo, in a 36px square with 6px corners and a 1.5px Indigo border, centred, inside a 44px tap target. Like a seal stamped at the end of a letter. It is a real button: pressing it stamps (scale to 0.88 and back, 200ms ease-out; no motion under reduced motion) and shows a caption under it in 0.875rem Slate, which stays. The caption, which is also the button's name, depends on the view: "That's the first post." (newest first), "You're all caught up." (oldest first), "That's every match." (search) and "That's every gallery." (galleries). Chosen by Tim from mockups, Dec 2026. An empty list shows its "No posts yet" message instead.

### Post Photos
The post page opens with its media viewer: one fixed box for every post, as wide as the content area (across all three columns from 1024px) and half the visible screen tall (50svh), clipped to 16px corners. Every post opens the same way whatever its first photo, and the title still shows on the first screen. Each photo or video still fills the box by cropping when that cuts at most 15% of it; anything further from the box's shape shows whole over a colour wash made from itself (blurred 56px, saturation 0.55, brightness 0.8), so the box never shows empty bars and never ghosts the photo. Panoramas fill a laptop box; ordinary photos usually sit over the wash there, and squarer ones fill a phone box. The box keeps its size as the reader swipes. The full-screen viewer still shows every photo whole. Nothing is printed on the photos: no title, no gradient. The only chrome is the previous/next arrows, centred vertically, and a dark pill at the bottom right with the position ("1 / 8") and a zoom icon. There are no dots.

### Post Heading and Sign-off
Under the photos: the date with the Share button beside it on phones (the date and Share sit in the right column from 1024px), then the title in the Display face, then every place by name as wrapping pin links. The small map follows the body on phones and sits in the left column from 1024px. The post ends with a quiet sign-off: a 1px Rule line either side of the torii in hanada. Older/Newer comes straight after it, then replies and the reply form, and the subscribe line closes the page (for readers and the author alike). Older/Newer is always one row, Older left and Newer right; below 640px the cards drop their thumbnails, Newer is right-aligned like a pager, and titles may run to 3 lines at 1rem.

### Replies
Plain text on the page, no card per reply, with 24px between top-level replies. Replies to a reply are indented behind a 2px Rule thread line on an unrounded container (a rail, not a card stripe). Tim's replies carry the hanada torii beside his name instead of a label. Every reply has a 28px square collapse button (a 16px drawn minus or plus, named "Collapse reply" or "Expand reply"). "Reply" is a text button with a 36px hit area. The reply form has a "Write a reply" heading, visually hidden labels with the placeholders "Your name" and "Write a reply…", and a "Post reply" button; opened from a reply it says who it answers ("Replying to Dad").

## Do's and Don'ts

### Do:
- **Do** treat everything in this file as the "before" picture: compare new work against it, but don't extend it.
- **Do** keep what works structurally: familiar navigation, generous touch targets, the photo-led lead post, flat surfaces, and motion that respects reduced-motion.
- **Do** keep text readable at large OS text sizes (PRODUCT.md accessibility commitment).
- **Do** keep the simple line-drawn torii mark in the nav (or something better with the same simplicity); it's the one part of this baseline Tim has chosen to keep. It is set in hanada (#3a6ea5).

### Don't:
- **Don't** add one-off hex colours or Tailwind palette colours (red-600, blue-500) in components; use the named tokens in app/globals.css.
