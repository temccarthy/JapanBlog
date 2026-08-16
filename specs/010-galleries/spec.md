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
  already on an existing post — or both, mixed.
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
  uploaded to an existing post (published or still a draft) instead of
  re-uploading them.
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
- allow the author to add a photo already uploaded to an existing post
  (published or draft) into a gallery, without re-uploading it
- allow the author to remove a photo from a gallery without affecting the
  post it may have been pulled from
- allow the same underlying photo to be referenced by more than one gallery
  and/or post at once
- detect, at upload time, when a freshly-uploaded file is byte-identical to
  a photo already stored (via a content hash), and silently reuse the
  existing photo/blob instead of storing a duplicate — no author-facing
  prompt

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
in parallel for galleries — the `kind` discriminator on `posts` (Key
Entities, above) is what makes that possible.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Gallery** — title, optional description, draft/published state,
  published timestamp, notified timestamp. A `kind: "post" | "gallery"`
  discriminator on the existing `posts` table, not a new table — so
  comments, notifications, and subscriptions keep working against it
  unmodified.
- **Photo** — a stored blob plus a content hash (used to silently dedup an
  upload that's byte-identical to one already stored). No longer owned by a
  single post: a photo can be referenced by any number of posts and
  galleries at once, and outlives any one of them being deleted — it's only
  actually removed when nothing references it anymore. This is a shift from
  today's `photos` table, where each row belongs to exactly one post with
  an on-delete cascade; see plan.md for how existing post photos migrate to
  the shared model.
- **Gallery Photo** — the link between a Gallery and a Photo: carries the
  gallery's own display order for that photo, independent of any order the
  same photo has in whatever post it also appears in.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- The author can build a gallery mixing fresh uploads and photos pulled
  from an existing post in one sitting, without re-uploading anything.
- A reader can find and open any published gallery from the Galleries tab
  in 2 clicks (tab, then gallery).
- Commenting on a gallery and getting notified of a new gallery both work
  exactly the way they already do for posts, with no separate reader-facing
  behavior to learn.
- Re-uploading a photo that's already stored somewhere on the site never
  creates a second copy of it, without the author having to notice or do
  anything about it.

## 9. Open Questions
<!-- Anything genuinely undecided. -->
- A bare `kind` discriminator on `posts` risks scope creep in the other
  direction — post-only fields (location, reminders) that don't make sense
  for a gallery. Worth a look in plan.md at whether any of those need to be
  made conditionally-required/nullable rather than just silently unused for
  galleries.
- The photo-picker UI (browsing an existing post's photos to pull into a
  gallery) is a simple list by post title — is title + date enough to find
  the right post at the current post count, or does it need thumbnails to
  browse by content?
- Migrating existing `photos` rows from post-owned (cascade-delete) to
  shared-by-reference (kept alive as long as anything points at it) touches
  every post's existing photos, not just new galleries — needs a careful
  migration plan, not just a schema change for new rows.
