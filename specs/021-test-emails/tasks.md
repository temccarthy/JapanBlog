# Tasks: Test Emails to a Subscriber

- [ ] T001 `lib/notifications.ts` extract `buildPublishEmail` (with `test` option) and `getLatestPublishedContent`; move the two notify functions onto them
- [ ] T002 `lib/email.ts` `sendBatch` returns IDs; add `getEmailStatus`
- [ ] T003 `describeEmailStatus` + unit tests (status mapping, "[Test] " subject)
- [ ] T004 `lib/actions/subscriptions.ts` `adminSendTestEmail`, `adminGetTestEmailStatus`
- [ ] T005 `OverflowMenu` close-on-choose (deferred so form submits still run)
- [ ] T006 `SubscriptionRow` ⋯ menu, status line, auto-check + "Check again"; page passes `canSendTest`, list drops `overflow-hidden`
- [ ] T007 Browser check on the E2E server (phone + desktop), lint, tsc, unit tests, full e2e suite
- [ ] T008 Bump version to 2.1.0, commit
- [ ] T009 Human sends a real test to their own address on production and confirms the row shows Delivered
