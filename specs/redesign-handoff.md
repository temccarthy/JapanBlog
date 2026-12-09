# Redesign Handoff (impeccable)

Read this first if you're picking up the site redesign in a new session. It records where the redesign stands, every decision Tim made and why, how Tim likes to work on design, the tooling, and what's left. The specs it points to hold the implementation detail.

Last updated: 2026-12-09, at commit after `f9986e8` on branch `design/impeccable` (not pushed; Tim pushes).

## 1. Where things stand

| Step | What | State |
|---|---|---|
| 0 | Install impeccable, write PRODUCT.md, record the "before" look in DESIGN.md | Done |
| 1 | Typography | **Shipped** (v1.23.0, refined v1.24.1) |
| 2 | Colour | **Shipped** (v1.24.0) |
| 3 | Home page + top bar | **Shipped** (v1.25.0–1.25.1, heading tweak v1.26.5): [018-home-redesign](018-home-redesign/spec.md), load-as-you-scroll still deferred |
| 4 | Post page + replies | **Shipped** (v1.26.0–1.26.6; media viewer reworked v1.27.0): [019-post-page-redesign](019-post-page-redesign/spec.md) |
| 5 | Wording (clarify) | Login/subscribe messages **shipped** (v1.24.2); reply messages are in 019 |
| 6 | Phones and touch (adapt) | Everything left is folded into 018 (F14) and 019 |
| 7 | Audit, polish, then a second critique | Audit **done** and its fixes **shipped** (v1.28.1–1.28.11). Polish and critique **next** |

Version is 1.28.11. The audit (2026-12-09) scored **15/20** before its fixes; after them the detector shows 0 findings on every reader page at phone and laptop sizes. The baseline critique scored **25/36** (Acceptable), with 33 findings. The detector went from 28 findings to 0 after steps 1 and 2.

## 2. What to do next, in order

018 and 019 are built (2026-12-08). Decisions made after the build: the home list is headed "Posts" in every view (no "Earlier posts" or "Search results"); the empty state reads "No replies yet."; the phone photo cap is 380px, not the mocked 460px, chosen from real screenshots (https://claude.ai/artifact/PJKqx4yxyso9WfRtjeka1f); the phone menu returns focus to its button on Escape only, which Tim accepted.

**Media viewer rework (v1.27.0).** After seeing 019 with real photos, Tim found the viewer too thin and inconsistent (it took the first photo's shape). Settled by grilling and a throwaway prototype (branch `prototype/media-viewer`, never merge; screenshots https://claude.ai/artifact/V9doZZUj7zzq5ZtrEH7dki and https://claude.ai/artifact/XPQ75KS8eLN8qoG3dM5oca): one fixed box, full content width across all three columns, half the screen tall; crop when that cuts at most 15%, otherwise the whole photo over a colour wash. Three columns stay; title stays on the first screen; video behaviour unchanged; full-screen viewer unchanged. Tim judged the old blur "sometimes ugly": if the wash still looks wrong on real photos, the parked option is a single colour taken from the photo. Terms are in GLOSSARY.md.

1. **Step 7:** `/impeccable polish`, then `/impeccable critique` on the home page and a post page. Compare against the saved baseline in `.impeccable/critique/` (it's gitignored, so on another machine the baseline is only the 25/36 score above).
2. Then the backlog in §7.

Work rules that apply to every build step (from CLAUDE.md, restated because they bit during this work):
- One logical change per commit, committed automatically once verified. Bump `package.json` for shipping changes (patch for tweaks, minor for features). `package-lock.json` gets only its two top version lines edited by hand: `npm install --package-lock-only` rewrites unrelated lines.
- Never push; ask Tim.
- Read `.claude/skills/impeccable/reference/craft-floor.md` before UI edits.
- Run `/impeccable` commands per their reference files.
- Keep DESIGN.md and `.impeccable/design.json` (the sidecar) in sync with every visual change. DESIGN.md is now a compact map; the full text is `.impeccable/design-full.md`. Edit the full text, then re-run `impeccable design-compact --write` (or ask) so the map follows.
- Don't start subagents without asking Tim. If you do get the OK, run one at a time.

## 3. Decisions (and what Tim rejected)

**Typography** (DESIGN.md → Typography):
- Titles: Shippori Mincho, weight 600, tracked -0.03em. Tim found the 700 weight "too wide".
- Body: Zen Kaku Gothic New 400 at 1.0625rem / 1.75. Tim kept it over sturdier options: BIZ UDPGothic, Noto Sans JP and Zen Kaku 500 were offered and declined.
- All sizes in rem, so text follows readers' larger-text settings.
- Rejected: Geist (overused), Writer's serif, Soft rounded, Gothic + Literata, Noto Serif JP, Zen Old Mincho, BIZ UDPMincho.

**Colour** ("Indigo harbour", DESIGN.md → Colors):
- Cool neutral paper `#f3f3f1` with white cards. Tim chose this over cream washi (`#f6f4ef`), because cream plus a serif trips the detector's cream-palette rule and reads as AI-default.
- Sumi ink `#1f2328`.
- Indigo `#2b4a78` for every link and action.
- **Torii in hanada `#3a6ea5`.** Tim wanted it blue, chose kon first, then switched to hanada.
- Status colours are solid tints, not alpha.
- Map pins are vermilion.
- Rejected palettes: Nagasaki sea, Pine and kinari, Sumi and vermilion.

**Torii mark:** Tim likes its simplicity. Keep it, or replace it only with something better that's just as simple.

**Home page** (spec 018):
- Monthly-journal layout. Call them **"posts", never "letters"**.
- Two columns on desktop.
- The newest post leads, with its opening lines, and its title is **not over the photo**.
- Search sits behind a magnifier in the top bar.
- Top bar is option 1: pages as words, tools as icons, and an account menu with Admin and Log out.
- Rejected:
  - a "New since your last visit" tag
  - "letters" wording
  - search always visible
  - a direct Admin button / pencil in the bar ("ugly"; Tim uses Admin often, so a one-click Admin is parked, not dead)
  - a reader account menu holding only Log out
  - Subscribe moving to the footer

**Post page** (spec 019):
- Photo first, at its natural shape, with no "See all photos" button.
- **Share stays at the top.**
- A quiet torii sign-off line.
- "Replies (N)", with no privacy line.
- Reply thread **style A**: plain text, spacing between replies (no separator lines), and a thread line for nesting. **No cards.**
- The torii marks Tim's replies (instead of an "Author" chip).
- **Keep the +/− collapse buttons**, at 28px.
- "Write a reply" heading, placeholders "Your name" / "Write a reply…", button "Post reply".
- Rejected: photos inside the story, title-first with a slideshow, "Write back to Tim", the privacy note, removing the +/− buttons.

**Audit fixes** (2026-12-09, chosen from before/after screenshots, https://claude.ai/artifact/13R48aJDDgtTqHXdA1Gizf):
- Post card titles: whole on phones, up to two lines in the desktop two-column grid (cards in a row share a height).
- Desktop post column: 40rem (about 84 characters a line), the midpoint Tim picked after a prototype of full width (~90) vs 38rem (~78); branch `prototype/post-measure`, never merge.
- About page: a visible "About me" heading.
- Newest/Oldest switch: even padding either side at every size.
- Declined: a "Skip to content" link.
- DESIGN.md North Star is now "The Harbour Journal".

**Wording:**
- Tim approves reader-facing copy line by line. Shipped: "That password didn't work. Double check it!"
- Reply messages are in the 019 plan. Two existing messages are deliberately unchanged: "Can't reply to that comment — it may have been deleted." and the rate-limit message.

## 4. How Tim likes to work on design

- **Show, don't describe.** Every visual decision got a side-by-side mockup published as a private claude.ai artifact, at **real device sizes** (phone 390 × 664, iPhone Safari's visible area; laptop 1280 × 720, scaled), using the site's real fonts, colours and mock content. Tim pushed back when frames weren't true phone heights.
- **Make claims checkable.** Measure them in a real browser (Playwright) before stating them, e.g. the free space in the nav bar or contrast ratios. One earlier claim ("overflows") turned out wrong when measured; the measurement replaced it.
- One decision per question, with a recommendation and its trade-off. Tim often picks a mix or adds tweaks; follow those exactly.
- Tim may change their mind after seeing the real site with real photos (the title weight and column widths both changed this way). Treat every step as reversible: one commit each.
- Don't put real reader data (comments, names) into artifacts or mockups; use the mock seed's content.

Mockup artifacts (private to Tim; read them with the Artifact tool's `read` action):
- fonts: https://claude.ai/artifact/B7qkbgd8w13CvUyFhs3Lwc
- fonts round 2: https://claude.ai/artifact/Cp2xoHWboECF6uxzcsopeE
- colour: https://claude.ai/artifact/EZ8KbgDYcqz97KKogRxw8F
- torii blues: https://claude.ai/artifact/5hAPyjgFZTZMAZtFWG3Koi
- home: https://claude.ai/artifact/R9oTVwXivUQZn9BLixz7Fp
- nav: https://claude.ai/artifact/D5K963ni1AFjxfvoZv91Zk
- post page: https://claude.ai/artifact/RA3toYU2YysPrtLMWZWMWG

## 5. Tooling and environment

- **impeccable 4.13.2** is installed locally and **gitignored** (`.claude/skills/impeccable/`, `.claude/agents/impeccable-*.md`). In a fresh checkout or worktree, reinstall with `npx impeccable@4.13.2 install --providers=claude --project --no-hooks`.
  - Its project files **are** committed: `PRODUCT.md`, `DESIGN.md`, `.impeccable/design.json`.
  - The design hook is deliberately off, recorded in `.impeccable/config.json` so doctor doesn't flag it. Run the detector by hand.
- **Test server:** `scripts/run-e2e-dev.sh` (port 3100, the throwaway E2E Neon branch, reader password `e2e-test-reader-password`). Load mock content with `npx tsx scripts/seed-e2e-mock.ts`: 15 posts, 4 galleries, placeholder SVG photos.
- **`npm run test:e2e` wipes the E2E database**, and its web server also needs port 3100. So stop run-e2e-dev.sh first, run the tests, then re-seed and restart.
- **`node scripts/design-check.mjs shots <dir> [--large-text]`** screenshots the reader pages at phone and laptop sizes.
- **`node scripts/design-check.mjs scan <out.json>`** runs the impeccable detector on them while logged in.
  - Tim uses Firefox and has no Chrome, so this uses Playwright's bundled Chromium through `--cdp`. The detector's own URL mode needs a Chrome install and can't log in.
  - It finds posts by title, so it survives re-seeding.
- The baseline critique snapshots live in `.impeccable/critique/` (gitignored) for `/impeccable polish` to pick up.

## 6. Gotchas hit during this work

- **zsh word-splitting breaks on this repo's paths** (`(authenticated)`, `[id]`), and macOS BSD `grep -Z` means decompress, not null-separate. For bulk edits across files, use a small Node script instead of `sed`/`xargs` pipelines.
- **Tailwind v4:** CSS outside a layer beats utility classes, so base element rules go in `@layer base`. `@theme inline` compiles token values into the utilities, so overriding a CSS variable at runtime doesn't restyle them.
- **Next 16 differs from training data.** Read `node_modules/next/dist/docs/` before using an API. The fonts doc confirmed `next/font` self-hosts (no requests to Google). The mutating-data doc shows the Server Action plus IntersectionObserver infinite-scroll pattern the 018 plan uses.
- **Photos have no stored dimensions.** 019 measures the first photo in the browser; storing dimensions would need a migration and its own spec.
- **The detector flags cream backgrounds** with serif titles as a slop pattern. That's why the paper is cool.

## 7. Backlog after 018 and 019 (not yet specced unless noted)

- **Load as you scroll:** specced in [020](020-load-as-you-scroll/spec.md) (moved out of 018), Dec 2026.
- **Step 7:** polish pass, then a second critique against the 25/36 baseline.
- **Photo captions / alt text (F17):** needs a schema change, so it gets a new spec. It would also give the lightbox captions.
- **Admin pages design review:** Tim asked for a separate design evaluation later. Colours already reached admin; layout untouched.
- **One-click Admin in the top bar:** parked. Tim uses Admin often; revisit with fresh options when the admin review happens.
- **Place names on post cards** are still cut to one line ("Hasa…" at large text); titles were fixed in v1.28.2.
- **Very large text on the smallest phones** (320px at 200%): a long word in a card title can break mid-word, since the line is narrower than the word.

## 8. Critique findings ledger (baseline 2026-12-07)

| Status | Findings |
|---|---|
| Done | F1, F2, F20 (type and sizes), F31, F32, F33, plus the column widths |
| In 018 | F3, F12, F13, F14, F15 (desktop), F19 (accepted as month-grouped two columns), F26, F27 |
| In 019 | F4, F5, F6, F7, F8, F9, F11, F16, F22, F23, F24, F28, F29 |
| Declined by Tim | F10 (photos in story), F18/F21 (quiet Share: Share stays at top), F25 ("New" marker) |
| Dropped | F30 (hover-only exact time; the full date is already shown after a day) |
| Backlog | F17 (captions, needs a spec) |
