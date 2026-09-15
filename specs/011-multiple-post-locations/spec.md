# Spec: Multiple Locations per Post

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
Lets a post carry more than one location. [008-post-locations](../008-post-locations/spec.md) deliberately capped a post at a single location ("More than one location per post" was one of its Non-Goals); in practice a single post often covers several places in one day — a school, a shrine, the restaurant afterwards — and only one of them can be pinned today. This increment lifts that cap: a post has an ordered list of locations, the first of which is its primary and behaves exactly as today's single location does everywhere text is shown, while every location in the list gets its own pin on the map page.

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- The author can attach several locations to one post and control their order.
- Readers see a pin on the map for every location of every published post, each pin leading back to the post it belongs to.
- Readers can tell which place a pin represents before clicking it.
- Nothing about how a post reads changes: a post still shows one location label, its first.

## 3. Non-Goals
<!-- Explicitly out of scope for this increment. -->
- Showing more than one location label on the timeline or the admin list — those still render only the primary as text (unchanged from 008). A post's own page is the exception: it lists every one of the post's locations (§5), each linking to that specific pin on the map.
- A map embedded in a post's own page showing that post's pins; the map page remains the only map a reader sees.
- Locations on galleries. A gallery (`kind='gallery'`, [010-galleries](../010-galleries/spec.md)) still has no location and its editor still shows no picker.
- Drawing a route/line between a post's locations, or ordering them by time of day. Order is the author's display order, nothing more.
- Filtering or sorting the timeline by location — still deferred, same as in 008.

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As the author, I pin three places on one post, reorder them so the one I want shown in text sits first, and save.
- As the author, I remove the middle of three locations from a post and the other two stay attached, in order.
- As the author, I reuse a place I pinned on an earlier post — including one that was only ever a secondary marker there.
- As a reader, I open the map and see all three of that post's places as separate pins.
- As a reader, I click one of them and can see both which post it belongs to and which of its places I clicked, then open the post.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- the location list -->
The system must
- allow a post to have any number of locations, including none
- keep a post's locations in an author-controlled order, where the first is
  the post's **primary** location
- treat every location identically to a 008 location otherwise: a coordinate
  plus a non-empty, author-editable label, never coordinates alone
- preserve every existing post's current location as that post's primary
  location, with no author action required

<!-- author editing -->
The system must
- let the author add a location to a post without disturbing the ones
  already attached
- let the author edit the label of, or remove, any one of a post's locations
  individually
- let the author reorder a post's locations, which is how the primary is
  chosen (whichever is first)
- offer the "reuse a previous location" shortcut against every location ever
  pinned on any post, not only primary ones, deduplicated by coordinate
- save every location change as part of the existing single save/publish
  submission, not through a separate save step

<!-- reader-facing text -->
The system must
- show a post's **primary** location label, and only that one, on the home
  timeline and the admin post list
- show every one of a post's locations, in order, on the post's own page,
  each linking to that specific location's pin on the map
- show nothing in those places when a post has no locations

<!-- map page -->
The system must
- show a pin on the map page for every location of every published post, so
  a post with three locations contributes three pins
- have every one of a post's pins link to that same post
- name, in a pin's popup, both the post(s) at that point and the location
  label, with the label truncated with an ellipsis when it is too wide for
  the popup rather than wrapping or widening it, and the full label available
  on hover; a label already shown once in a popup is not repeated for every
  other post sharing that same point
- keep clustering, fit-to-bounds, the Google Maps link, and the published-only
  filter behaving as they do today, now over locations rather than posts
- open a post's **primary** location when the map is deep-linked to a post
  with no location specified (`/map?post=<id>`), or a specific location when
  one is (`/map?post=<id>&loc=<position>`)

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md) for the cross-cutting principles that apply. Two are load-bearing here:

- **Sustainable for solo maintenance.** This increment adds no new third-party service, dependency, or ongoing cost — the map, tile, and geocoding stack chosen in [008's plan §2](../008-post-locations/plan.md) (MapLibre GL + OpenFreeMap + Nominatim, no API keys) is unchanged. It is a data-shape change plus the editor and map work that follows from it.
- **Targeted testing.** The one piece of genuinely non-trivial new logic is parsing and validating a *list* of locations submitted from one form, which is unit-tested; the migration of existing single locations is verified against real data before and after; everything else is manual.

The migration is the durability risk worth naming: every existing post's location has to survive being moved out of the `posts` row, and it is not recoverable from anywhere else if it is dropped.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Location** — coordinate (latitude/longitude) plus a place-name label, auto-filled on creation and always editable. Belongs to exactly one Post, and holds its position within that post's ordered list. A Post has zero or more; the one at the first position is the Post's primary. (In 008 this was at most one per Post, stored on the Post itself.)

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- A post can be given three locations, reordered, and saved in one submission; reopening the editor shows the same three in the same order.
- After the migration, every post that had a location before still shows the same label in the same places, and the map still has a pin for it.
- The map page shows one pin per location: a post with three locations is three pins, each opening that post.
- A pin's popup names the post and the place, and a long label such as "Emukae Junior High School, Emukae, Nagasaki" does not widen the popup or wrap.
- Removing a post's primary location promotes the next one to primary everywhere text is shown, with no other edit needed.
