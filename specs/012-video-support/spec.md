# Spec: Video Support

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
Lets a post or gallery contain videos alongside its photos, in one order the author controls — a photo, then a video, then another photo. Until now a post's visual content has been photos only ([001-japan-blog-mvp](../001-japan-blog-mvp/spec.md)), and the year's worth of moments that were filmed rather than photographed have had nowhere to go. A video is added by pasting a YouTube link, and plays where it sits in the carousel: swiping to it starts it, muted, the way family already expect video to behave in a feed.

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- The author can add a video to a post or gallery by pasting a YouTube URL, with no upload and no new storage.
- Videos and photos live in a single ordered list the author arranges freely — a video can be first, last, or anywhere between two photos.
- A reader swiping through a post's media reaches a video and it simply starts playing, without a tap.
- A reader who wants sound can turn it on, and nothing ever makes noise before they ask for it.
- Everywhere the site shows a single still image to stand for a post, a video can be that still.

## 3. Non-Goals
<!-- Explicitly out of scope for this increment. -->
- **Google Photos videos.** A Google Photos share link is a web page, not a video: there is no embed and no stable file URL, so it cannot be played inline or autoplayed. Pasting one is not supported, and the feature does not degrade into a link-out card for it.
- **Uploading video files to the site's own storage.** Video bytes would put real, recurring bandwidth cost against the free-tier constraint in [constitution.md](../constitution.md), and phone footage would need transcoding the site has no way to do. Videos are hosted on YouTube, by the author, outside this site.
- Other video hosts (Vimeo, Google Drive, direct `.mp4` links).
- Trimming, cropping, rotating, or otherwise editing a video from inside the site.
- A per-video caption, title, or description field. Photos have none either; the post body is where words go.
- Video-only posts being treated as a distinct kind, the way a gallery is. A post with only videos is an ordinary post.
- Playing several videos at once, or continuing playback while the reader is looking at something else.
- Proactively monitoring whether a post's videos still exist on YouTube — no
  background health check, no cron, no stored "is it still alive" state. A
  video that has gone away is discovered when someone tries to play it (§5),
  which is the only moment it matters.
- Videos in notification emails. Email clients cannot play them; a digest keeps using a still image, which a video now supplies (§5).

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As the author, I upload the day's photos, paste the YouTube link to the clip I filmed at the festival, and drag it into place between the second and third photo.
- As the author, I paste a link that isn't a YouTube video and am told so immediately, rather than finding a broken tile after saving.
- As the author, I remove a video from a post the same way I remove a photo, and the remaining items close the gap in order.
- As a reader on my phone, I swipe through a post and the video starts playing on its own when it comes into view, silently.
- As a reader, I tap the speaker control to hear it, then swipe on; the next video I reach does not blast audio at me.
- As a reader, I open a post's media fullscreen starting on a video, and it plays there too.
- As a reader on the home timeline, I see a post whose first item is a video, showing a still from it with a play badge, and I can tell it's a video before opening it.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- the media list -->
The system must
- let a post or a gallery hold photos and videos in a single, author-ordered
  list, with no restriction on where a video may sit in it
- treat a video as an ordinary member of that list everywhere the list is
  counted, ordered, or navigated — swiping, arrows, the photo count, and the
  fullscreen view all include videos
- keep every existing post's photos in exactly the order they are in today,
  with no author action required

<!-- author editing -->
The system must
- let the author add a video by pasting a YouTube URL, in any of the forms
  YouTube hands out (`youtube.com/watch?v=`, `youtu.be/`, `/shorts/`), with
  surrounding whitespace and extra query parameters tolerated
- reject anything that is not a recognizable YouTube video link at paste
  time, with a message saying so, and add nothing to the post
- show the video in the editor's media grid as a tile like any photo —
  draggable, reorderable, and removable by the same controls
- save a video's addition, removal, and reordering through the same
  immediate-write path photos already use, not a separate save step
- let the same video be added to more than one post or gallery, as photos
  can be

<!-- reader playback -->
The system must
- start a video playing, muted, as soon as it becomes the item on screen in
  an inline carousel, without requiring a tap
- in the fullscreen view, never autoplay: a video opens on its still with a
  play control and the sound control below, and a tap starts it. Moving
  away and coming back shows the still again (changed Dec 2026, Tim)
- pause a video when the reader moves away from it, and never leave more
  than one video playing at a time
- in the inline carousel, a video is a preview only — it plays, muted, but
  offers no controls of its own; tapping it opens the fullscreen view,
  the same as tapping a photo opens the lightbox at that photo
- once in the fullscreen view, let a reader pause, scrub, and go
  fullscreen (the browser's own native fullscreen) on a playing video

<!-- when autoplay doesn't happen -->
The system must
- show a still with a play control, never a frozen or blank frame, before a
  video has ever started playing — while it isn't yet mounted, and when the
  browser or device refuses autoplay. Once a video has started, a later
  pause shows YouTube's own paused frame and controls, not the still —
  ordinary video-player behavior, not a reversion to a thumbnail
- not attempt autoplay at all when the reader's system asks for reduced
  motion; the still with its play control is the whole experience then, and
  playing is entirely the reader's choice

<!-- sound -->
The system must
- keep every video in an inline carousel muted for the whole of a reader's
  visit, with no way for playback on the home timeline or a post's inline
  carousel to produce sound unexpectedly
- offer a clearly visible, touch-sized control on a fullscreen video's
  still that turns sound on or off before it plays, working on phones as
  well as desktop; once the video is playing, YouTube's own controls handle
  sound and this control is gone
- remember, for the rest of a reader's visit, whether they last chose sound
  on or off (with this control or YouTube's own), and start subsequent
  fullscreen videos that way — while inline playback stays muted regardless

<!-- a video that has gone away -->
The system must
- recognise, at the moment playback is attempted, that a video has been
  deleted, made private, or had embedding disabled
- replace it in place with the site's own message saying the video is no
  longer available, in the site's own visual language, rather than leaving
  the reader looking at YouTube's error screen
- keep the rest of the post's media list working and in order around it

<!-- video as a still -->
The system must
- render a still image for a video, with a play badge over it, anywhere the
  site shows one image to stand for a post or gallery: the timeline card,
  the featured post, the admin list, and the editor's grid
- use a video's still when it is the first item of a post that has no photo
  before it, rather than skipping to the first photo
- show a sensible placeholder, not a broken image, if that still cannot be
  fetched
- count videos alongside photos in a post's media count badge, as one
  number covering everything in the list

<!-- privacy -->
The system must
- embed videos through YouTube's privacy-enhanced (no-cookie) embed
- not load a video's player at all until the reader is on, or moving
  toward, that item — so a reader who never swipes to a video never
  contacts YouTube on that page
- state on the About page, in the author's own words, that posts can
  contain YouTube videos and that watching one is visible to YouTube

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md) for the cross-cutting principles that apply. Three are load-bearing here:

- **Low ongoing cost.** Choosing YouTube over self-hosted video is this requirement deciding the feature's shape: video bytes are the one kind of content that would reliably push this site off free tiers. Nothing here adds a paid service or a metered resource.
- **Reader privacy.** This is the first feature that puts a third party on the reading path. A reader watching a video is visible to YouTube, and the honest framing is that the no-cookie embed narrows this rather than removing it: it suppresses personalised-advertising cookies, not all storage, and only really holds until playback starts. The two things that actually reduce exposure are not loading the player until it is wanted, and saying plainly on the About page that this is how videos work.
- **Responsive on mobile and desktop.** A video has a fixed aspect ratio that photos do not, and most of them will be phone footage shot vertically. Letterboxing inside the existing carousel frame is acceptable; a video breaking the frame's height or causing layout shift on load is not.

Two durability risks are worth naming. A YouTube video that the author later deletes or makes private is gone from an old post with no warning, and the site has no way to know in advance; the most it can do is notice at play time and say so gracefully. And the site's media ordering now depends on an external service being reachable at read time; a post must still render, in order, with a placeholder where a video is, if YouTube is blocked or down.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Media item** — what a post or gallery's ordered list is made of. Today every item is a Photo; this increment makes it either a Photo or a Video. An item holds its position within one post's list, independent of any order it has in another post that also shows it (unchanged from [010-galleries](../010-galleries/spec.md)).
- **Video** — a reference to a YouTube video: its video id, plus the still image derived from it. Holds no bytes of its own. Like a Photo, it can be referenced by any number of posts and galleries and outlives any one of them being deleted.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- A post can be given photo, video, photo in that order, and a reader swiping through it sees exactly that order on both phone and desktop.
- Swiping onto a video starts it playing with no tap, with no audio, and swiping off it stops it.
- Unmuting a video fullscreen and opening the next one fullscreen keeps sound on; returning to the timeline and swiping through an inline carousel produces no sound at all.
- With autoplay blocked, or reduced motion requested, every video shows its still and a play control that works.
- A `youtu.be/` link, a `youtube.com/watch?v=` link, and a `/shorts/` link all add the same video; a Google Photos link is refused with a message.
- A post whose first item is a video shows that video's still, with a play badge, on the home timeline.
- A post containing a video still renders in the right order, with no layout shift and no broken image, when YouTube is unreachable.
- Opening a post that contains a video, without swiping to it, makes no request to YouTube and sets no cookie from it.
- A post whose video has been deleted on YouTube shows the site's own "no longer available" card, not YouTube's error screen, and the post's other media still work.
