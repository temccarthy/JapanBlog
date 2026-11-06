# Spec: Pinned Galleries and Pulling from Galleries

## 1. Overview
Two small additions to [010-galleries](../010-galleries/spec.md). The author
can pin published galleries to the top of the Galleries tab, so a "best of"
gallery is the first thing a reader sees. And when building a gallery, the
author can pull photos from other galleries, not only from posts.

## 2. Goals
- A pinned gallery is obviously pinned: it sits first in the list and
  carries a visible pin badge.
- Several galleries can be pinned at once.
- The author can pull existing photos out of any other gallery (draft or
  published) while building a gallery, the same way they already can from
  posts.

## 3. Non-Goals
- Pinning posts, or pinning anything on the home timeline.
- A hand-ordered set of pins. The most recently pinned gallery goes first.
- Pulling videos from other posts or galleries (still not supported from posts either,
  per [012-video-support](../012-video-support/spec.md)).

## 4. User Scenarios
- As the author, I pin my "best photos" gallery and it jumps to the top of the
  Galleries tab with a pin on it.
- As the author, I unpin it later and it drops back to its normal date order.
- As the author, while building a gallery or a post, I open the picker, choose
  photos from another gallery or post, and add them without re-uploading.
- As a reader, I open the Galleries tab and see the pinned galleries first,
  clearly marked.

## 5. Functional Requirements
The system must
- allow the author to pin and unpin a published gallery
- list pinned galleries before all others in the Galleries tab, most recently
  pinned first, with the rest in the usual order
- mark pinned galleries with a visible pin badge on their card
- show the pin state to the author in the admin gallery list
- drop a gallery's pin when it is moved back to drafts, so republishing it
  doesn't silently re-pin it
- offer the photo picker in both the post and the gallery editor, listing
  posts and galleries alike, excluding the item being edited
- attach a photo pulled from a gallery by reference, as with posts, leaving
  the source gallery untouched

## 6. Non-Functional Requirements
See [constitution.md](../constitution.md). Pinning is one nullable column and
one extra sort key; no new tables, routes or dependencies. Pin and unpin are
author-only Server Actions that re-check the session themselves.

## 7. Key Entities
- **Pin** — a nullable `pinnedAt` timestamp on `posts`. Set means pinned;
  later timestamps sort first. Only meaningful for published galleries.

## 8. Success Criteria
- Pinning a gallery moves it to the top of the Galleries tab with a visible
  pin, and unpinning puts it back.
- Pinning two galleries shows both first, the later pin above the earlier.
- Moving a pinned gallery to drafts and republishing leaves it unpinned.
- Both editors' pickers list other galleries' and posts' photos, and adding
  them works.
