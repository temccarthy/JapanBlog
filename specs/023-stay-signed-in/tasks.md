# Tasks: Stay Signed In

- [x] T001 `lib/sign-in.ts`: `passwordFingerprint`, `checkSignIn`, `needsRenewal`, `LEGACY_SIGN_IN_CUTOFF`
- [x] T002 `tests/unit/sign-in.test.ts` covering plan §7 (written first, watched fail)
- [x] T003 `lib/session.ts`: drop `maxAge: undefined`, fix the comment, add `pw`/`renewedAt` to `SessionData`, run `checkSignIn` in `getSession()`
- [x] T004 `lib/actions/auth.ts`: `login` stamps `pw` and `renewedAt`
- [x] T005 `proxy.ts`: reject invalid (clear cookie, redirect), upgrade legacy, renew at most daily
- [x] T006 `tests/e2e/stay-signed-in.spec.ts`: cookie expires about 30 days out for both roles
- [x] T007 Manual check on the E2E server: browser restart keeps the sign-in; an old cookie gets upgraded
- [x] T008 Lint, tsc, unit and e2e suites
- [x] T009 Bump version to 2.3.0, commit
- [ ] T010 (after the cutoff date) delete the legacy branch from `checkSignIn`
