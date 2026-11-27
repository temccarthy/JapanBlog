# Spec: External Images

## 1. Overview
<!-- What is this thing, who is it for, why does it exist. No tech talk. -->
Lets the author add a photo to a post or gallery by pasting a link to an image that lives somewhere else on the web, the same way a YouTube video is added today ([012-video-support](../012-video-support/spec.md)). This is for pictures the author didn't take: a map, a poster, a museum's photo of the temple. Uploading those copies someone else's picture into the site's own storage. Linking keeps it at its source. To readers, an outside image is just another photo in the post. Only the author's editor marks it as coming from outside.

## 2. Goals
<!-- The handful of outcomes that matter, as capabilities not tasks. -->
- The author can paste an image link into the same box that takes YouTube links, and it becomes a photo in the post.
- An outside image behaves like any other photo everywhere: ordering, the carousel, fullscreen, the cover still, the media count, and the photo picker.
- Readers' browsers never contact the outside host, so readers stay as private as they are with uploaded photos.
- In the editor, the author can tell at a glance which photos are outside images.

## 3. Non-Goals
<!-- Explicitly out of scope for this increment. -->
- Copying the image into the site's own storage. Keeping someone else's picture at its source is the point.
- Attribution, captions, or a "source" credit shown to readers. Photos have no caption field; the post body is where a credit goes.
- SVG images. An SVG file is a document that can carry script, not just pixels.
- Resizing or making thumbnails of outside images. They are served as the source provides them.
- Checking in the background whether an outside image still exists. Like a deleted YouTube video, a vanished image shows up when someone views it.
- Any marker on reader-facing pages showing that an image came from outside.

## 4. User Scenarios
<!-- Short narratives: "As a ___, I ___." -->
- As the author, I paste a link to a Wikimedia photo of Gunkanjima into the link box under my photos, and it appears in the grid like an upload, with a small badge saying it's from outside.
- As the author, I paste a link to a web page by mistake, not to an image, and I'm told immediately that it isn't an image. Nothing is added.
- As the author, I paste a YouTube link into the same box, and it still adds a video.
- As the author, I pull an outside image into a gallery through the "pick from another post" picker, and it still has its badge.
- As a reader, I swipe through a post with an outside image in it and can't tell it apart from the author's own photos.
- As a reader, I open a post whose outside image has since been taken down at its source. I see a placeholder in its place, not a broken-image icon, and the rest of the post works.

## 5. Functional Requirements
<!-- Numbered, testable MUST statements, derived from the scenarios above. -->

<!-- adding -->
The system must
- accept, in the editor's existing link box, either a YouTube link (handled exactly as today) or a link to an image
- treat a link as an image only if fetching it returns a JPEG, PNG, WebP, GIF, or AVIF image under a size limit, whatever the URL looks like, so links with no file extension work
- reject anything else when the author clicks Add (a web page, an SVG, a dead link, an oversized file, an address on a private network) with a message saying so, and add nothing
- store a given image link once, however many posts or galleries it is added to, the way a photo or video is stored once

<!-- behaving like a photo -->
The system must
- treat an outside image as a photo everywhere the media list is shown, ordered, counted, reordered, removed, or used as a post's cover still
- offer outside images in the photo picker alongside uploaded photos
- forget an outside image once nothing references it anymore, the way an orphaned photo or video is cleaned up, without trying to delete anything at the outside host

<!-- the admin badge -->
The system must
- mark outside images with a small, recognisable icon in the editor's media grid and in the photo picker
- show no such mark on any reader-facing page

<!-- privacy and safety -->
The system must
- deliver outside images to readers through the site itself, behind the password gate, so a reader's browser never makes a request to the outside host
- only ever fetch the exact links the author added, never an arbitrary address supplied in a request
- refuse to fetch from loopback, private-network, or link-local addresses, including through a redirect

<!-- when it's gone -->
The system must
- show a placeholder, not a broken image, wherever an outside image can no longer be fetched, keeping the rest of the post's media in order around it

## 6. Non-Functional Requirements
<!-- Qualities: performance, simplicity, durability, accessibility. -->
See [constitution.md](../constitution.md) for the cross-cutting principles that apply. Three are load-bearing here:

- **Reader privacy.** Pointing a reader's browser at an arbitrary outside host would show every reader's IP address to whoever runs that host, on every page view, with no player-style delay to narrow it (unlike YouTube's lazy player). Serving the image through the site removes that entirely. Notification emails are the one exception: email clients can't pass the site's password gate, so emails link the outside image directly, the same deliberate exception video stills already make.
- **Low ongoing cost.** Serving the image through the site costs some function bandwidth. Each reader's browser caches the image, the audience is family, and the size limit caps the worst case. No new paid service.
- **Security.** The site's server fetches a URL the author typed. That is only allowed for an author, only for stored links, and only to public addresses. This is the feature's one real attack surface, so it gets unit tests.

The durability risk is the same one videos have: an image the outside host moves or deletes is gone from old posts without warning. The most the site can do is degrade gracefully.

## 7. Key Entities
<!-- The "nouns" of the system and roughly what each holds. -->
- **Photo**: unchanged in role. A Photo's bytes now live either in the site's own storage (an upload) or at an outside link (an external image). It holds exactly one of the two. Shared, ordered, and cleaned up exactly as before.

## 8. Success Criteria
<!-- How you'd know it worked. Concrete and checkable. -->
- Pasting a `.jpg` link, an extensionless image link, and a YouTube link into the same box adds a photo, a photo, and a video.
- Pasting a web page link or an SVG link is refused with a message.
- Outside images show their badge in the editor grid and the photo picker, and nowhere on reader pages.
- Opening a post with an outside image makes no request from the browser to the outside host.
- An outside image whose source is gone shows a placeholder, and the post's other media still work.
