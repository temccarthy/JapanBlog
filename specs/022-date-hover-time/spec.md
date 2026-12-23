# Spec: Time on Hover for Dates

## 1. Overview
Post and gallery dates show only the day ("Dec 22, 2026"). Readers can't
see what time something went up. Replies already show their full time when
you hover, but that uses a browser tooltip, which phones never show.

This adds a small tooltip to every date that isn't a link: hover, tap or
focus it and it shows the full time in Japan time. Replies move to the same
control, so hover and tap work the same everywhere.

## 2. Goals
- A reader can find out what time a post or gallery went up.
- It works on a phone by tapping, not just on desktop by hovering.
- One date control behaves the same in every place it appears.

## 3. Non-Goals
- Cards (home timeline, search, gallery list). Their dates sit inside a link,
  so a tap must still open the post.
- Admin screens and the photo picker.
- Showing the time in the reader's own time zone. Dates stay pinned to Japan
  time.
- Changing what the visible date text says.

## 4. User Scenarios
- As a reader on a laptop, I hover the date on a post and see
  "Dec 22, 2026, 3:41 PM JST".
- As a reader on a phone, I tap the date under a post's title. The same
  text appears. Tapping it again, tapping elsewhere, or waiting a few
  seconds closes it.
- As a reader using the keyboard, I tab to the date and the time appears.
- As a reader, I hover a reply's "3h ago" and get the same tooltip as the
  post date, and tapping it works on my phone.
- As a reader, I see the lead post on the home page. Its date shows the
  time too, while its title and photo still open the post.

## 5. Functional Requirements
The system must
- show the full date and time in Japan time with "JST" (the existing
  `formatDateTimeJapan` text) in a tooltip
- open the tooltip on hover, on tap, and on keyboard focus
- close it on a second tap, a tap outside it, Escape, losing focus, or after
  a few seconds
- apply to the lead post date, the date on the post page, the date on the
  gallery page, and reply timestamps
- leave card dates and admin dates as plain text
- show nothing extra when there is no published date

The system must not
- navigate or trigger anything when the date is tapped
- change the visible date text or its layout
- shift the surrounding layout when the tooltip opens

## 6. Success Criteria
- Hovering or tapping each of the four date locations shows the Japan-time
  tooltip on desktop and a phone-width browser.
- Card dates still just link through to their post.
- Replies show the tooltip the same way as post dates.
