# Tasks: Time on Hover for Dates

- [x] T001 `components/DateTooltip.tsx` shared control (hover, focus, tap toggle, outside-tap/Escape/timeout close, no click bubbling)
- [x] T002 `LeadPost.tsx` uses `DateTooltip`
- [x] T003 `PostContent` takes `publishedAt: Date | null` instead of a label; both date spots use `DateTooltip`; post page passes the date
- [x] T004 `GalleryContent` and gallery page, same change
- [x] T005 `Comments.tsx` swaps the `title` for `DateTooltip`
- [x] T006 Browser check on the E2E server (phone + desktop), lint, tsc, unit tests, e2e suite
- [x] T007 Bump version to 2.2.0, commit
