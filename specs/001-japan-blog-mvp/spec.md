# Spec: Japan Trip Blog — v1 (MVP)

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
I want to write a travel blog-style website for sharing my photos and experiences with my friends and family. I have moved to Japan to work as an Assistant Language Teacher in the JET program for at least a year, and I have trouble keeping all my friends and family informed of everything that's going on all the time. The website will serve as a way to keep lots of people in the loop for where I've been, what I'm doing, how I'm feeling, and make it easy for them to stay updated and reach back out to me.

This spec (001) covers v1 — the smallest coherent version of the site: publishing posts, browsing them, sharing them, and keeping the site private. Additional capabilities are tracked as later increments — see Roadmap at the bottom of this file.

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- I can post photos and text to the website, with a title and control over photo order.
- Posts show up in a timeline and are easily viewable.
- Readers can easily share a post with others via a link (still behind the password gate).
- The site is gated behind a single login page: a shared reader password (that I send out) keeps it away from bots/strangers, and a separate author password grants me posting/management access.
- Readers can find a way to reach me directly (e.g. email/phone), even before comments (002) exist.
- The site has an About page with context that isn't regular post content (e.g. who I am, what this trip/blog is).

## 3. Non-Goals
<!-- Explicitly out of scope, not currently committed to any version. -->
- Video/other media beyond photos and text.
- Text-based or time-based search/filtering of posts.
- Individual reader accounts/logins.
  - Cookies and sign-in remembering so users don't need to sign in every time
- Note for Plan phase: implement v1 auth as a single login surface where the password entered determines role/access level (reader vs. author), using a normal session-based approach rather than a hardcoded check — this is the shape a real accounts system would take later, so extending it (rather than replacing it) should be possible.
- SMS and/or web push notifications as an alternative to email digest (SMS has per-message/international cost and needs opt-out handling; web push is free but restricted on iOS unless the site is installed to the home screen).
- Bug reporting or feature requests

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As the author, I write a post and upload several photos in one sitting, then publish it.
- As the author, I log in through the same landing page as readers, using my own password, which grants me access to write and manage posts.
- As a first-time reader, I receive a link and a shared password from the author, open the site, enter the password, and land on the timeline of posts.
- As a reader, I open a link to a specific post shared by someone else, and I'm prompted for the password before viewing it.
- As a reader, I find the author's contact info (e.g. email or phone) displayed on the site and use it to reach out directly.
- As a reader, I visit an About page to learn about the author and the trip/blog itself.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- author posting -->
The system must
- allow the author to create text and/or image posts
- allow the author to publish posts to the timeline
- allow the author to edit posts
- allow the author to delete posts
- require posts to have a title
- allow the author to specify image order
- sanitize user input coming from the author on posts

<!-- timeline -->
The system must
- display all published posts in a timeline, newest first
- give each post its own dedicated page

<!-- sharing -->
The system must
- allow users to share posts via link
- prompt users for the password before viewing content reached via a shared link

<!-- password page -->
The system must
- prompt any visitor for a password on a single shared landing page, used by both readers and the author
- grant reader-level access (view posts and the timeline) when the reader password is entered
- grant author-level access (reader-level access, plus the ability to create/edit/publish posts and perform other site maintenance) when the author password is entered

<!-- contact info -->
The system must
- display the author's contact information (e.g. email and/or phone) somewhere visible on the site

<!-- about page -->
The system must
- provide an About page containing static content about the author and/or the trip/blog, separate from the timeline of posts

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md) for cross-cutting principles that apply to this spec (responsive, low cost, reader privacy, sustainable maintenance, targeted testing).


## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Post** — title, date, body text, ordered list of Photos.
- **Photo** — image data, order/position, belongs to one Post.

Not modeled as entities — config/static content, no multiple instances or
independent lifecycle, likely edited directly rather than through a
data-driven UI:
- Reader password, author password
- Author contact info (email/phone)
- About page content

Not modeled as an entity for a different reason — a derived view over
existing data, not a thing with its own fields or storage:
- Timeline (all Posts, sorted by date — nothing to store beyond Post itself)

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- The author can publish a post with photos in well under 15 minutes.
- A reader can go from receiving a link to reading a post in 2 clicks or fewer.
- A reader can get a link to a post to share in 1 click
- A first-time reader can get past the password gate without confusion or needing help from the author.
- After entering the password, a reader can see the full list of published posts, newest first.


## 9. Open Questions
<!-- Anything genuinely undecided. -->


## Roadmap (future increments, in priority order)
- **002-replies** — flat (non-threaded) comments on posts.
- **003-subscriptions** — reader + author email subscriptions, immediate/digest choice, subscriber maintenance.
- **004-drafting** — save/view/edit drafts before publishing.
- **005-threading** — upgrade comments to support threaded/nested replies.
- **006-posting-reminders** — remind the author to post after a configurable period of inactivity.
- **007-timeline-browsing** — sort, search, and paginate the timeline.
- **008-post-locations** — attach locations to posts and view them on a map.
