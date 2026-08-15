# Spec: Galleries

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
Adds a photo-focused counterpart to blog posts — a gallery is a curated set of
photos (a hike, a film roll, a scenery collection) with its own title and
description but no long-form writing, reachable from its own nav tab
alongside Home, Subscribe, and About. Builds on
[001-japan-blog-mvp](../001-japan-blog-mvp/spec.md)'s posts/photos model,
[002-replies](../002-replies/spec.md)/[005-threading](../005-threading/spec.md)'s
comment system, and [003-subscriptions](../003-subscriptions/spec.md)'s
notification pipeline — this spec extends those to a second content type
rather than building parallel systems for galleries. From
[random-thoughts.txt](../random-thoughts.txt): "a photos focused tab, for
film or hikes or scenery groups or smth."

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- The author can create a gallery: a title, an optional description, and a
  set of photos.
- A gallery's photos can be freshly uploaded, or pulled in from photos
  already on an existing published post — or both, mixed.
- Readers reach galleries from a dedicated nav tab, browse a list of
  published galleries, and open one to see its full photo set.
- Publishing a gallery notifies subscribers the same way publishing a post
  does.
- Readers can comment on a gallery the same way they comment on a post.

## 3. Non-Goals
<!-- Explicitly out of scope for this increment. -->
- Reordering or curating photos *within* an existing post from this
  feature — galleries are additive, not a replacement for how post photos
  work today.
- Automatic gallery creation (e.g. auto-grouping a post's photos into a
  gallery on publish) — every gallery is deliberately assembled by the
  author.
- Nested galleries or a gallery-of-galleries.
- Location/map integration ([008-post-locations](../008-post-locations/spec.md))
  for galleries — galleries don't get pins on the map in this increment.

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As the author, I create a new gallery, give it a title and description,
  and upload photos to it directly.
- As the author, while building a gallery, I pull in photos I already
  uploaded to a specific published post instead of re-uploading them.
- As the author, I save a gallery as a draft and come back to finish it
  later, the same as a post.
- As the author, I publish a gallery, and subscribers get notified.
- As a reader, I open the Galleries tab and see every published gallery.
- As a reader, I open a gallery and browse its photos.
- As a reader, I comment on a gallery.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- gallery authoring -->
The system must
- allow the author to create, edit, and delete a gallery (title required,
  description optional)
- allow the author to save a gallery as an unpublished draft and publish it
  later, mirroring the post draft/publish flow from
  [004-drafting](../004-drafting/spec.md)
- allow the author to upload photos directly to a gallery
- allow the author to add a photo already uploaded to an existing published
  post into a gallery, without re-uploading it
- allow the author to remove a photo from a gallery without affecting the
  post it may have been pulled from

<!-- browsing -->
The system must
- provide a dedicated "Galleries" nav tab, alongside Home/Subscribe/About
- list every published gallery for readers, newest first
- provide a gallery detail page showing its title, description, and full
  photo set (reusing the existing carousel/lightbox from
  [SwipeableStage](../../components/SwipeableStage.tsx))
- respect the existing password gate — unpublished galleries are only
  visible to the author, same as draft posts

<!-- comments & notifications -->
The system must
- allow readers to comment on a published gallery, reusing the existing
  comment/reply/moderation system as-is
- notify subscribers when a gallery is published, reusing the existing
  immediate/weekly digest pipeline as-is

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md) for cross-cutting principles that
apply to this spec (responsive, low cost, reader privacy, sustainable
maintenance, targeted testing). Principle 4 (sustainable for solo
maintenance) is the load-bearing one here: comments and notifications
**must** be reused from the existing post infrastructure, not reimplemented
in parallel for galleries — see Open Questions for the schema approach that
makes that possible.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Gallery** — title, optional description, draft/published state,
  published timestamp, notified timestamp. Conceptually a sibling of Post;
  see Open Questions for whether it's a literal new table or a discriminator
  on the existing one.
- **Gallery Photo** — a photo belonging to a gallery, either its own
  freshly-uploaded blob, or a reference to a Photo already belonging to
  another (published) post. Carries the gallery's own display order.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- The author can build a gallery mixing fresh uploads and photos pulled
  from an existing post in one sitting, without re-uploading anything.
- A reader can find and open any published gallery from the Galleries tab
  in 2 clicks (tab, then gallery).
- Commenting on a gallery and getting notified of a new gallery both work
  exactly the way they already do for posts, with no separate reader-facing
  behavior to learn.

## 9. Open Questions
<!-- Anything genuinely undecided. -->
- **Schema approach**: does a Gallery reuse the `posts` table (a `kind:
  "post" | "gallery"` discriminator, so comments/notifications/subscriptions
  work unmodified) or live in its own `galleries` table (cleaner
  separation, but requires generalizing comments/notifications/subscriptions
  to reference either table)? The discriminator approach is the more direct
  read of principle 4, but a bare discriminator on `posts` risks scope creep
  in the other direction (post-only fields — location, reminders — that
  don't make sense for a gallery). Worth resolving in plan.md.
- How does the author pick photos from an existing post to pull into a
  gallery — browse by post title, search, or something else? Only from
  *published* posts, or drafts too (given only the author ever sees a
  draft anyway)?
- Can the same photo appear in more than one gallery?
- If the source post a gallery pulled a photo from is later deleted, what
  happens to that photo inside the gallery — removed, or does the gallery
  need its own independent copy of the blob URL so it survives?
- Does the admin area get a combined Posts+Galleries list, or a separate
  "Galleries" admin section mirroring the existing Posts one?
- Should the home timeline surface galleries at all (e.g. a "new gallery"
  card mixed in chronologically), or are they only ever reachable via the
  dedicated tab?
