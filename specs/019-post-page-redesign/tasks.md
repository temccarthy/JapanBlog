# Tasks: Post Page Redesign

Ordered; each group is one commit, verified before the next. See [plan.md](plan.md).

## A. Photos and heading
- [x] A1. MediaCarousel: drop `overlay`, aspect-driven stage from the first item's natural ratio (4/3 reserved), height caps, remove dots
- [x] A2. PostContent: title under the photo; phone header row (date + Share, title, all places); delete the "Multiple locations" dropdown; mobile mini map after the body

## B. Ending and replies
- [x] B1. Ending order: body → mobile map → torii sign-off → replies → Older/Newer → subscribe (AdjacentPosts passed as its own prop)
- [x] B2. Comments: "Replies (N)", no privacy line, no cards, spacing + thread rail for nesting, torii instead of "Author", 28px SVG +/− with "Collapse/Expand reply"
- [x] B3. CommentForm: sr-only labels, "Your name" / "Write a reply…", "Post reply", "Write a reply" heading, "Replying to {name}"; the two approved message changes in lib/actions/comments.ts (plan §4)
- [x] B4. Update e2e locators for the new wording; full e2e suite green

## C. Titles, verification, docs
- [x] C1. generateMetadata on post and gallery pages (shared cached loader, same visibility rule) + e2e: draft title never in a reader's document.title
- [x] C2. Screenshots (phone/laptop, landscape/portrait/panorama first photo, 150% text), keyboard pass, detector 0 findings
- [x] C3. DESIGN.md Components + sidecar; minor version bump with the final shipping commit
