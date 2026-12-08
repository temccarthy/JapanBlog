# Plan: Post Page Redesign

Technical plan for [spec.md](spec.md). Task-level steps are in [tasks.md](tasks.md). It follows DESIGN.md (Indigo harbour, Shippori Mincho titles, rem-only type) and the chosen mockup (photo first, reply style A, spacing between top-level replies). No migrations; no Server Action or auth changes.

## 1. Photos first, at their natural shape

`components/MediaCarousel.tsx`:

- Drop the `overlay` prop and its bottom gradient. PostContent is the only caller that passes one.
- Replace the fixed `heightClass` (`h-64 md:h-96`) with an aspect-driven stage:
  - The stage's `aspect-ratio` starts at 4/3 (reserved space) and switches to the first item's real ratio once its image fires `onLoad` (`naturalWidth / naturalHeight`). For a video first item it stays 16/9.
  - The width is capped with `min(100%, maxHeight * ratio)`, where maxHeight is 23.75rem on phones and 26.875rem from `lg` (380px and 430px; phones were mocked at 460px, lowered to 380px on 2026-12-08 so a three-line title under a portrait photo stays on a 390 × 664 screen). That keeps the title on the first screen.
  - **Superseded 2026-12-08 (v1.27.0):** the stage is now one fixed box (full content width, 50svh tall) with photos cropped up to 15% or shown whole over a colour wash. Tim found the shape-following stage too thin and inconsistent across photo shapes and videos. Decided by grilling plus a throwaway prototype on branch `prototype/media-viewer`; see DESIGN.md → Post Photos.
  - The stage keeps the first item's shape as the reader swipes. Later photos of a different shape fit inside it (as `fit="contain"` does today) rather than resizing the stage on every swipe, which would jump the page.
- Remove the dots row. The existing "1 / N" count badge, bottom right, becomes the only position indicator.
- Arrows stay vertically centred. There's no longer anything else in that band, so the arrow/dot collision (critique F8) is gone, and so is the uncapped dot row (F28).
- `galleries/[id]` doesn't use MediaCarousel (it has GalleryMediaGrid), so nothing else changes.

## 2. Heading below the photos

`app/(authenticated)/posts/[id]/PostContent.tsx`:

- The `<h1>` moves out of the carousel into the centred 35rem column, under the photo.
- Phones (below `lg`), the existing mobile header row is reworked:
  - date on the left and the Share button on the right (the current Share control, kept at the top as requested), then the title
  - then every location label as a wrapping row of pin + label links to `/map?post=…&loc=…`, the same links the desktop rail uses
  - the "Multiple locations" dropdown is deleted (F11)
- Desktop: the left rail (places and mini map) and right rail (date, Share, Edit) stay as they are. The title sits at the top of the centre column, aligned with the rails.
- The mobile mini map renders after the body (`lg:hidden`), reusing `PostLocationMiniMap` linked to `/map?post=…`.

## 3. Ending order

In PostContent, the children currently put AdjacentPosts inside the body, before Comments. `posts/[id]/page.tsx` stops passing AdjacentPosts as part of the body and passes it as its own prop. PostContent renders, in order:

1. body
2. mobile map
3. sign-off divider
4. `<Comments>`
5. AdjacentPosts
6. subscribe line

The sign-off divider is a small component: a 1px rule either side of the torii icon in `text-torii`, `aria-hidden`.

## 4. Replies (components/Comments.tsx, components/CommentForm.tsx)

These are shared with the gallery page.

- Heading: "Replies (N)" in the title face. The "Anyone with the password can see comments" line is deleted.
- Each reply loses its card background, border and padding. Top-level replies are separated by spacing (`space-y-4`). Nested replies sit in a container with `ml-3 pl-4 border-l-2 border-line`.
  - This is a thread rail on an unrounded container, not a decorative stripe on a card, so it doesn't conflict with the craft-floor ban on side stripes, which is about rounded boxes.
- The "Author" chip is replaced by `<TorriIcon className="size-4 text-torii" aria-label="Tim (author)" />` before the name.
- The collapse toggle becomes a `size-7` button containing a 16px minus or plus icon drawn as SVG (not the "−" and "+" glyphs). Its aria-labels become "Collapse reply" / "Expand reply", with `aria-expanded` kept.
- The reply link stays text ("Reply") with a `min-h-9` hit area.
- `CommentForm`:
  - The visible labels become visually hidden (`sr-only`), with placeholders "Your name" and "Write a reply…".
  - The default submit label becomes "Post reply".
  - A form opened from a reply shows "Replying to {name}" above the fields, from a new `replyingToName` prop that Comments passes (F6).
  - The top-level form gets the heading "Write a reply".
- Reader-facing wording on these pages changes from "comment" to "reply" in the UI (headings, labels, buttons, aria-labels). The delete confirm stays author-only wording. The admin, the notification bell and emails keep "comment" (out of scope).
- `lib/actions/comments.ts` messages, as approved by Tim: "You must be signed in to comment." becomes "You've been signed out. Enter the password again to reply."; "This post isn't available for comments." becomes "This post isn't up anymore, so you can't reply to it." (it fires when the post is missing or unpublished; there is no "close replies" feature). The deleted-parent and rate-limit messages stay word for word. Update any e2e assertion that matches the old text.

## 5. Page titles

`generateMetadata` in `posts/[id]/page.tsx` and `galleries/[id]/page.tsx` returns `{ title: \`${title} · Tim goes to Japan\` }`.
- It reuses the page's existing data loader, wrapped in React `cache()` if it isn't already, so the query doesn't run twice.
- It applies the same visibility rule as the page: a draft or scheduled post a reader can't see gets the plain site title, never its draft title. It does this by calling the same session and visibility check the page uses (defense in depth).

## 6. Tests and verification

- No new unit-testable logic. The ratio and layout are presentational. Per the constitution, this is verified manually.
- E2E: the existing comments, threading and post-visibility specs must still pass. Locators that use the old text ("Post comment", "Comments (", "Author") get updated to the new wording, with no behaviour change. Add one assertion to post-visibility: a draft's `document.title` doesn't leak the draft title to a reader.
- Manual, via the screenshot scripts:
  - phone 390×664 and laptop 1280×720, with a landscape, a portrait and a panorama first photo
  - 150% text
  - keyboard through the replies
  - the detector scan for 0 findings
- DESIGN.md Components (Photo Hero to Post photos, Comments to Replies) and the sidecar are updated, with a minor version bump.

## Risks

- **Photo first-load shift:** the stage goes from 4:3 to the real ratio once the image loads, one possible jump. The image is `priority`-loaded, so on a normal connection it lands before the reader has scrolled. If it's noticeable, the follow-up is storing dimensions at upload, which needs a migration and its own spec.
- **E2E locator churn** from the wording change. Contained to updating selectors; any behavioural failure is a real bug, not churn.
