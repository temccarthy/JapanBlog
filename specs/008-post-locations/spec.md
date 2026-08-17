# Spec: Post Locations & Map

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
Adds a location to posts and a dedicated map page showing where each post was made from. Builds on [001-japan-blog-mvp](../001-japan-blog-mvp/spec.md). [007-timeline-browsing](../007-timeline-browsing/spec.md) explicitly deferred location-based filtering/tagging to "a future location spec" — this is that spec, though this increment covers attaching locations and viewing them on a map, not filtering the timeline by location (see Non-Goals).

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- The author can attach a location to a post.
- Readers can view a map page showing a pin for every post that has a location.
- Readers can go from a pin on the map to the corresponding post.

## 3. Non-Goals
<!-- Explicitly out of scope for this increment. -->
- Filtering or sorting the timeline by location (the axis 007 deferred here) — this spec adds the location data and the map view; timeline filtering by location can be a later increment built on top of this one.
- Location-based search radius or "posts near me" for readers.
- More than one location per post — a post has at most one.

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As the author, I attach a location to a post while writing or editing it.
- As a reader, I visit the map page and see a pin for every post that has a location.
- As a reader, I click a pin on the map and land on the post it belongs to.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- post locations -->
The system must
- allow the author to attach a location to a post by picking a point on an
  interactive map, either by clicking/dragging a pin directly or by first
  using a search box to jump the map to a place name (search narrows the
  view; the pin's final coordinate is still set by the map, not the search
  result directly)
- auto-fill the location's label: the search match when the author reaches
  the point via search, or a reverse-geocoded place name when they set the
  point by a direct map click/drag with no search involved — a location is
  never left with a blank/coordinates-only name
- allow the author to edit the auto-filled label to whatever they prefer
  before saving
- allow the author to leave a post without a location (optional, not required)
- allow the author to edit or remove a post's location
- allow at most one location per post

<!-- map page -->
The system must
- provide a dedicated map page showing a pin for each published post that has a location
- cluster pins that are near each other at the current zoom level into a
  single marker showing a count, splitting apart as the reader zooms in
  (standard map-cluster behavior)
- on load, fit the map's initial zoom/pan to frame every visible pin
- allow a reader to open a post by selecting its pin (or, for a cluster, by
  zooming in until it splits and then selecting a pin) on the map
- when a reader selects a pin, show the post's title/label and offer two
  actions: open the post, or open the same coordinate in Google Maps (a new
  tab, via a plain Google Maps URL — no Google API key or SDK involved)
- only show pins for posts the reader is allowed to view (respect the existing password gate from 001)

<!-- inline post indicator -->
The system must
- show a small text label (e.g. "📍 Nagasaki, Japan") on a post's own page
  when that post has a location
- show nothing on a post's own page when that post has no location

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md) for cross-cutting principles that apply to this spec (responsive, low cost, reader privacy, sustainable maintenance, targeted testing). Low cost is particularly relevant here: the map renderer is MapLibre GL (open-source, no API key), tiles are served by OpenFreeMap (free, unlimited, no signup), and both place search and reverse geocoding (turning a clicked coordinate into a suggested label) go through Nominatim (OpenStreetMap's free geocoding service, rate-limited to roughly 1 request/second — plenty for a single author setting a location occasionally). None of the three requires an API key or a billing account, keeping this feature at zero ongoing cost, consistent with the constitution. The tradeoff is depending on community-run free infrastructure rather than a commercially-backed SLA.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Location** — coordinate (latitude/longitude) and a place-name label, always auto-filled (search match or reverse-geocoded) and always editable by the author; belongs to at most one Post.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- The author can attach a location to a post in under 30 seconds.
- A reader can open the map page and see pins (or clusters) for all posts that have locations, without needing to know their names in advance.
- A reader can go from a pin to the full post in 1 click (2 for a clustered pin: zoom to split, then click).
- The map page, search box, and inline post label all work without any API key or billing account configured.
