# Spec: Architecture Deepening 2

## 1. Overview
Five refactors that each put scattered rules behind one module with a small
interface, continuing 017-architecture-deepening. Each part also fixes the
bugs that the scattering caused. All of them were found by reading the code,
not by reproducing them:

- The notification bell, the reply digest and the weekly digest always link
  to `/posts/...`, so their links to a gallery open a 404.
- Changing a subscriber's email to one already in use shows the author the
  failed SQL. The code meant to handle two sign-ups with the same email at
  the same moment never runs.
- "Send me a link" on the manage-subscription page can be pressed without
  limit, and each press can send a real email.
- A photo row that ends up attached to nothing keeps its files in Blob
  forever, because the daily cleanup counts them as in use.
- One location without a name stops the whole post from saving, with only
  "Invalid location." to explain it.
- If another device saves while photos are uploading, the editor reloads and
  loses track of those uploads.

Built in this order, one commit per part, with the riskiest last. Each part
can ship on its own.

- A: Emails and the bell
- B: Subscribers
- C: Stored photos
- D: Location list
- E: Media queue

## 2. Goals
- Every link to a post or gallery, in an email or the bell, opens the right
  page.
- What a post or gallery looks like in an email (link, excerpt, photo) is
  worked out in one place, from its row.
- The author isn't emailed about replies they wrote themselves.
- Subscriber rules live in one module, and nobody ever sees a database error
  from them.
- An uploaded photo that no post or gallery uses is eventually deleted, row
  and files, however it came to be unused.
- An unnamed location never stops the author's writing from saving.
- Uploads keep their pick order, their errors and their place on screen, and
  the rules for that can be tested without a browser.

## 3. Non-Goals
- Moving the reply rules (posting, deleting, read state) into their own
  module. Replies only share the new attempt limiter and lose the emails
  about the author's own replies.
- Visual changes to the editor, the bell or the emails beyond the wording in
  section 5.
- Counting location edits as unsaved changes (017 section 9, still open).
- Resuming uploads after the tab is closed.
- Anything section 9 of 017 left waiting for a decision.

## 4. User Scenarios
- As the author, I open the bell, tap a reply on a gallery, and land on that
  reply.
- As a weekly subscriber, I get a digest after a week with two posts and a
  gallery. It says "2 new posts and 1 new gallery this week", and the
  gallery's link opens the gallery.
- As the author, I answer a reader's reply and get no email about my own
  answer.
- As the author, I change a subscriber's email to one that's already
  subscribed. I'm told that email is already in use, in plain words.
- As a subscriber with an old link, I ask for a fresh one and get it. Someone
  pressing the button over and over is told to wait.
- As the author, I add a location, don't name it, and keep writing. My
  writing saves, and a note beside the location says it needs a name.
- As the author, I press Publish with that location still unnamed. Nothing
  is published, and I'm told to name or remove it.
- As the author, I place two locations quickly, one after the other. Both
  get their names filled in.
- As the author, I pick ten photos on my laptop, then save the same post on
  my phone. The laptop finishes the uploads first, then loads the latest
  version with all ten photos in it.
- As the author, I tap a link to another page while photos are uploading,
  and I'm asked whether to leave.

## 5. Functional Requirements

### Part A: Emails and the bell
The system must
- work out an item's kind, title, link, excerpt and photo in one place, from
  its row, for the new-post email, the test email, both digests, the reply
  email and the bell
- link to a gallery's own page everywhere, including the link to a single
  reply in the bell
- use a gallery's description as it is in the weekly digest, as the new-post
  email does
- label a gallery's link "View the gallery →" in the weekly digest, and keep
  "Read the post →" for posts
- name both kinds in the weekly digest's subject, preview and heading:
  "2 new posts and 1 new gallery this week", or only the kind that has
  something new. Weeks with only posts read as they do now
- leave the author's own replies out of the instant reply email and the
  reply digest, and send no reply digest when nothing else is new
- keep the rules for who gets each email, and when, exactly as they are

### Part B: Subscribers
The system must
- check and tidy the email address and frequency in one place, for
  subscribing, changing a subscription and the author's add and edit forms
- treat two sign-ups with the same email at the same moment as one new
  subscription and one change to it, with no error
- answer an address already in use, on the author's add and edit forms, with
  "That email is already subscribed."
- never show a database error's text, in this module or anywhere else a
  failed action's message reaches the screen
- limit "Send me a link" together with the subscribe form: 3 tries in 5
  minutes from one internet connection, counted across both. Past that, show
  the subscribe form's message: "You're submitting this too quickly — please
  wait a few minutes and try again."
- count a try the same way whether or not the address is subscribed, so the
  limit gives nothing away
- use one attempt limiter for subscribers and replies, keeping each one's
  own limit and message
- keep requireAuthor() as the first line of every author action

### Part C: Stored photos
The system must
- have one module own a stored photo from attaching to deletion
- leave no unused photo or video row behind when attaching fails partway,
  for example because the post was deleted during the upload
- each day, before the existing file cleanup, delete uploaded photos that no
  post or gallery uses and whose files are at least a day old
- check again, in the same statement that deletes a photo's row, that
  nothing uses it
- treat a photo deleted at the moment it's being reused as gone, so the
  editor uploads the file again instead of showing an error
- keep the daily cleanup's safety stops, and count these photos' files
  toward them
- delete an abandoned empty draft in a single statement that checks it's
  still empty, so a title or photo saved at that moment is never lost
- list what the new cleanup would delete, without deleting anything, from
  the existing hand-run script

### Part D: Location list
The system must
- keep the list of locations, the selected one and the name lookups in one
  module that doesn't need a map
- look up each location's name separately, so placing a second one doesn't
  cancel the first one's lookup
- never overwrite a name the author typed
- on Save and autosave, store everything else and leave out a location with
  no name. It stays on screen with "Add a name to save this location."
  beside it
- on Publish and Schedule, stop before anything is saved and show "Name or
  remove the unnamed location first."
- still reject a location whose coordinates are missing or out of range

### Part E: Media queue
The system must
- keep the media list, the upload jobs, the order of changes and the undoing
  of failed changes in one module that doesn't depend on React
- add photos in the order they were picked, whichever finishes first
- let one failed upload hold up nothing after it, and let it be retried
- show each photo or video once, however many times it's added
- put a failed reorder or removal back without disturbing later changes, as
  today
- wait for running uploads to finish before reloading a version saved on
  another device
- ask before leaving the page mid-upload: "Photos are still uploading. Leave
  anyway?" Closing the tab shows the browser's own wording. If there is also
  unsaved writing, show only the existing unsaved-changes question
- keep an empty draft while its photos are uploading, as today
- keep the editor's own saves and media changes from overlapping (017 Part C)

## 6. Non-Functional Requirements
See [constitution.md](../constitution.md). No migrations, no new
dependencies, no new paid services. The photo cleanup runs in the existing
daily job. The pages and actions keep their own session and author checks.

Testing is targeted. The logic in parts A, D and E, and the choice of what
part C deletes, gets unit tests with in-memory stand-ins. A few e2e tests
cover the parts that need the database. Part E's tests are written before
the code moves.

Before part C reaches production, the author runs the listing script against
the real site and checks what it would delete.

## 7. Key Entities
No stored data changes shape.

- **Unused photo**: a photo row that no post or gallery uses. Its age is
  that of its stored file, since photo rows have no date of their own. An
  outside image or a video stores no file here, so an unused one costs
  nothing and the daily cleanup ignores it.
- **Unnamed location**: a location in the editor whose name is blank. It
  exists only in that tab.
- **Attempt**: one try at subscribing, asking for a link, or replying,
  counted by internet connection. Subscribing and asking for a link share a
  count. Replies have their own.

## 8. Success Criteria
- The bell, the reply digest and the weekly digest link to `/galleries/...`
  for a gallery (unit), and tapping a gallery reply in the bell opens it
  (e2e).
- Changing a subscriber to an email already in use shows the plain message
  and no SQL (e2e).
- A fourth "Send me a link" within 5 minutes shows the wait message (e2e).
- A failed attach leaves no photo row behind, and the daily cleanup picks
  unused photos over a day old and nothing else.
- A post with an unnamed location saves its title and body, and won't
  publish (e2e).
- Photos picked together land in pick order when a later one finishes first,
  and a reload waits for running uploads (unit).
- All existing unit and e2e tests pass after each part.

## 9. Needs Human Decision
1. **Clearing the name of a location that's already saved.** Leaving out
   every unnamed location means that if the author clears a saved location's
   name to retype it, and autosave runs at that moment, the place disappears
   from the post until it has a name again. On a published post, readers
   would see it go. Recommendation: until it's renamed or removed, keep the
   saved version of that location, with its old name, and leave out only
   locations that were never saved.
