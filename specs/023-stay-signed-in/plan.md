# Plan: Stay Signed In

## 1. Root cause
`lib/session.ts` sets `cookieOptions.maxAge: undefined` so the cookie is a
browser-session cookie. iron-session (v8, `getSessionConfig`) treats an
explicit `maxAge: undefined` as "no expiry" and also sets `ttl` to 0, so
the sealed data never expires either. The existing comment calling `ttl` "a
hard backstop" is wrong: today's seals are valid forever, and only the
browser dropping the cookie ends them.

## 2. Cookie lifetime
Remove `maxAge` from `cookieOptions`. iron-session then sets
`maxAge = ttl - 60s`, and the seal expires at `ttl`. Keep `ttl` at 30 days.
Rewrite the comment to say what is true.

## 3. Session data
```ts
interface SessionData {
  role?: Role;
  pw?: string;        // password fingerprint for that role
  renewedAt?: number; // ms since epoch of the last re-issue
}
```

### Password fingerprint
`pw = base64url(HMAC-SHA256(SESSION_SECRET, <role's password hash>))`,
truncated to 16 bytes. Use Web Crypto (`crypto.subtle`) so the same code
runs in `proxy.ts` and in Server Components. The hash changes whenever the
password changes (bcrypt salts are random), so the fingerprint changes too.
HMAC means the cookie never carries anything derived from the hash alone.

## 4. One validity check (`lib/sign-in.ts`)
Pure functions, no Next imports, so they can be unit tested:

- `passwordFingerprint(role, env)`: async, as above.
- `checkSignIn(session, { now, fingerprints, legacyCutoff })` returns one
  of:
  - `invalid`: no role, a `pw` that doesn't match its role, or no `pw`
    after the cutoff
  - `legacy`: no `pw` before the cutoff (signed in before release)
  - `valid`
- `needsRenewal(session, now)`: true when `renewedAt` is missing or more
  than 24h old.

`LEGACY_SIGN_IN_CUTOFF` is a constant date, release day + 30 days, fixed in
the code. That closes the switchover gap without a follow-up deploy. A
later cleanup can delete the legacy branch.

## 5. Where it runs
- **`proxy.ts`** (the route gate): after loading the session, run
  `checkSignIn`. On `invalid`: clear the cookie (`session.destroy()` onto a
  redirect response) and redirect to `/login`. On `legacy`: stamp `pw` and
  `renewedAt`, then save. On `valid` with `needsRenewal`: stamp `renewedAt`,
  then save. Saving re-seals with a fresh 30-day `ttl` and `maxAge`, which
  is the sliding window.
- **`getSession()`** (the second auth layer, used by about 15 pages,
  actions and routes, including `api/photos/upload`, which the proxy matcher
  skips): run the same check, and on `invalid` drop `role` from the returned
  object so every `session.role` reader sees signed-out. It can't write
  cookies from a Server Component, so it never renews; renewal only happens
  in the proxy.
- **`login`** (`lib/actions/auth.ts`): set `pw` and `renewedAt` along with
  `role`.
- `requireAuthor()` doesn't change, because it goes through `getSession()`.

## 6. Edge cases
- Renewal adds a `Set-Cookie` to at most one response per device per day.
  Gated pages are dynamic already, so there's no caching concern.
- Changing a password means changing the hash env var on Vercel and
  redeploying. Old fingerprints stop matching on the next request.
- Rotating `SESSION_SECRET` still signs everyone out, as before.
- Beta has host-only cookies, as before (separate sign-in).

## 7. Testing
- **Unit** (`tests/unit/sign-in.test.ts`): `checkSignIn` for a match, a
  changed password, a missing `pw` before and after the cutoff, a missing
  role, and a role/fingerprint mismatch (reader `pw` on an author session);
  `needsRenewal` at 0, 23h and 25h; the fingerprint is stable for one hash
  and different for another.
- **E2E** (`tests/e2e/stay-signed-in.spec.ts`): after signing in as reader
  and as author, the cookie's `expires` is about 30 days from now (within a
  minute or so), not -1.
- **Manual** on the E2E server: sign in, restart the browser, and confirm
  you're still signed in.
- Lint, tsc, the full unit and e2e suites.

## 8. Versioning
Minor bump (new feature) to 2.3.0.
