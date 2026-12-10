# Spec: Post Page Redesign — Photo First, Quieter Replies

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
The impeccable design critique (Dec 2026) found the post page fights its own writing:
- the title is printed over the photos and covers them
- every photo is squeezed into a fixed-height box
- the slideshow's dots collide with its arrows
- on phones, the places hide behind "Multiple locations"
- the replies look like a forum widget
- the post ends by pointing away from itself (Older/Newer) before anyone can reply

This spec reworks the post page. The first photo leads at its natural shape, the date and title follow beneath it, and the post ends with a quiet sign-off, the replies, and a reply form, before the links onward.

The layout was chosen from mockups at real phone and laptop sizes (photo first, thread lines for replies). Fonts and colours are already settled in DESIGN.md. The gallery page shares the replies section, so the reply changes apply there too.

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- The post opens with its first photo at the photo's natural shape, not cropped or squeezed into a fixed box, and nothing printed on top of it.
- The date, Share button, title and places come right after the photo, with every place visible on phones too.
- Photos remain browsable in the same viewer as today, with a clear "1 / 8" count and no row of dots.
- The post ends with a quiet sign-off, then the replies, then the reply form, then Older/Newer and Subscribe.
- Replies read as a conversation: plain text, nesting shown by indentation and a thin thread line, and Tim's replies marked by the torii.
- Each post's browser tab and bookmark carry the post's own title.

## 3. Non-Goals
<!-- Explicitly out of scope, not currently committed to any version. -->
- Showing photos inside the story where the text mentions them (mocked up as "photos inside the story", not chosen). Photo links in the text keep opening the viewer.
- Photo captions or alt text (needs a schema change; a separate spec).
- Storing photo dimensions in the database. The natural shape is measured in the browser.
- Changing what replies can do (posting, threading, deleting, unread marking all stay as in 002/005/009).
- The galleries page layout beyond its replies section.

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As a reader on my phone, I open a texted link and see the first photo whole, then the date, the title and where Tim was.
- As a reader, I swipe or tap the arrows to see the rest of the photos, and the count tells me how many there are.
- As a reader, I finish the post, see a small torii sign-off, read the replies, and write my own reply right there.
- As a reader, I can tell at a glance which replies answer which, and which ones are from Tim.
- As a reader, I collapse a long side conversation with its −, and open it again with +.
- As a reader with several tabs open, each tab shows the post's title.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- photos -->
The system must
- show the post's media viewer first, sized to the first photo's natural shape (capped in height so the title is visible on the first screen of a phone and a laptop)
- never place the title or a gradient over the photos
- show a "current / total" count on the viewer, and no per-photo dots
- keep swipe, arrows, the full-screen viewer, and photo links in the text opening the viewer at that photo

<!-- heading -->
The system must
- show, below the photos: the publish date with the Share button beside it (phones) or in the right column (desktop), then the title, then every place by name
- on phones, show a single place in full under the date, and fold two or more into a "Multiple locations" menu there (reversed from "list all places in full" by Tim, Dec 2026: the full list pushed the title down); show the small map after the post body
- on desktop, keep places and the small map in the left column, and the date and Share in the right column

<!-- ending -->
The system must
- end the post body with a quiet divider carrying the torii mark
- then show the replies, under the heading "Replies (N)", with no privacy line beneath it
- then the reply form, headed "Write a reply", with fields that say "Your name" and "Write a reply…" (still labelled for screen readers), and a "Post reply" button
- then the Older/Newer links, then the subscribe line

<!-- replies -->
The system must
- show replies as plain text on the page (no card per reply), with space between top-level replies
- show nested replies indented behind a thin vertical thread line
- mark Tim's replies with the torii mark beside the name, instead of an "Author" label
- keep a collapse/expand control on every reply, as a − / + button at least 28px square
- when replying to someone, say who ("Replying to Dad") on the reply form

<!-- page title -->
The system must
- set each post's and gallery's browser title to "{title} · Tim goes to Japan"

<!-- reply messages (wording approved by Tim, Dec 2026) -->
The system must
- say "You've been signed out. Enter the password again to reply." when a reply is sent without a session
- say "This post isn't up anymore, so you can't reply to it." when the post was unpublished or deleted while the reader was replying
- keep the existing "Can't reply to that comment — it may have been deleted." and rate-limit messages exactly as they are

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md). Specific to this spec:
- Accessibility: every control is keyboard reachable with a visible focus ring; reply form fields keep real labels (visually hidden); +/− buttons have "Collapse reply" / "Expand reply" names; text survives 150% text size.
- Layout stability: the photo area reserves a 4:3 box until the first photo's real shape is known, so the page jumps at most once.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
No new entities and no migrations.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- On a 390 × 664 phone screen, a landscape first photo and the start of the title are both visible without scrolling; on a 1280 × 720 laptop, the photo and the full title are.
- A portrait photo is no longer letterboxed into a short, wide box on phones.
- Nothing leads away from the post (Older/Newer, Subscribe) before the replies and reply form.
- A reader can identify Tim's replies without reading names.
- The impeccable detector reports no findings on post pages.
