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
- Reverse geocoding a coordinate into a human-readable place name automatically (see Open Questions).
- Location-based search radius or "posts near me" for readers.

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As the author, I attach a location to a post while writing or editing it.
- As a reader, I visit the map page and see a pin for every post that has a location.
- As a reader, I click a pin on the map and land on the post it belongs to.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- post locations -->
The system must
- allow the author to attach a location to a post
- allow the author to leave a post without a location (optional, not required)
- allow the author to edit or remove a post's location

<!-- map page -->
The system must
- provide a dedicated map page showing a pin for each published post that has a location
- allow a reader to open a post by selecting its pin on the map
- only show pins for posts the reader is allowed to view (respect the existing password gate from 001)

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md) for cross-cutting principles that apply to this spec (responsive, low cost, reader privacy, sustainable maintenance, targeted testing). Low cost is particularly relevant here — mapping/tile providers vary widely in free-tier terms (see Open Questions).

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Location** — coordinate (latitude/longitude) and optionally a place name/label; belongs to one Post.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- The author can attach a location to a post in under 30 seconds.
- A reader can open the map page and see pins for all posts that have locations, without needing to know their names in advance.
- A reader can go from a pin to the full post in 1 click.

## 9. Open Questions
<!-- Anything genuinely undecided. -->
- How does the author set a post's location — search/pick on a map, type coordinates, or auto-detect from photo EXIF GPS data (if present)?
- Which mapping/tile provider to use, given the constitution's low-cost principle (e.g. free-tier limits, API key requirements)?
- Can a post have more than one location (e.g. a travel-day post covering multiple stops), or exactly one?
- When multiple posts share the same or a very close location, do their pins cluster/group on the map, or overlap?
- Does the map page need its own zoom/pan-to-region behavior on load (e.g. centered on Japan, or fit to all pins)?
- Should individual post pages also show a small inline map/location indicator, or does location only surface via the dedicated map page?
