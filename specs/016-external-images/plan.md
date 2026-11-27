# Plan: External Images

Technical plan for [spec.md](spec.md). Extends the media model from
[012-video-support/plan.md](../012-video-support/plan.md). An external image
is a **Photo** whose bytes live at an outside URL instead of in Vercel Blob,
not a third media kind.

## 1. Schema: a Photo holds exactly one of a blob or a source URL

```ts
// lib/db/schema.ts, photos
blobUrl: text("blob_url"),                  // was .notNull()
contentHash: text("content_hash").unique(), // was .notNull()
// New. Set only for an external image. Unique, so the same link pasted
// into a second post reuses this row (the role contentHash plays for
// uploads and youtubeId plays for videos).
sourceUrl: text("source_url").unique(),
```

Invariant: exactly one of `blobUrl` and `sourceUrl` is set. `contentHash` is
set if and only if `blobUrl` is. Unlike `post_media`'s photoId/videoId, this
one **is** enforced by the database, through two CHECK constraints in the
same migration:

```sql
CHECK ((blob_url IS NULL) <> (source_url IS NULL))
CHECK ((content_hash IS NULL) = (blob_url IS NULL))
```

The reason: dropping NOT NULL takes away a guarantee every existing upload
has today, and "the action is the only writer" isn't something Postgres can
check (Thinker review). The read helper still drops any row that breaks the
rule, loudly.

`sourceUrl` is capped at 2048 characters in the action. A very long value
would fail the unique btree index with an error other than 23505, so the
"reuse the existing row" path would never run. Both unique indexes use
Postgres's default NULLS DISTINCT, so any number of rows can leave either
column NULL.

Why a Photo and not a third kind:

- Every reader-facing render site (27 `type === "photo"` branches across 12
  files) already treats a photo as "an image at `blobUrl`/`thumbUrl`". An
  external image is exactly that from a reader's point of view, so none of
  those sites change.
- The picker (spec §5) works by `photoId` through `attachExistingPhoto`, so
  it comes for free.
- A separate `external_images` table would need a third `post_media` FK, a
  third MediaItem variant, and a branch at every render site, all to draw
  the same `<img>`.

Migration: `drizzle-kit generate`. It only drops two NOT NULLs and adds one
nullable unique column, so it moves no data. Apply with
`npm run db:migrate:e2e` (agent) and `npm run db:migrate` (human), then
check that the `__drizzle_migrations` row counts match.

## 2. Reading: `MediaItem` gains `external`

```ts
// lib/media.ts, photo variant
| { type: "photo"; id; photoId; blobUrl: string; thumbUrl: string | null;
    position; external: boolean; sourceUrl: string | null }
```

For an external image, `toMediaItem` (lib/posts.ts) sets
`blobUrl = "/api/external-image/<photoId>"`, `thumbUrl = null`,
`external = true`, and `sourceUrl` to the stored link. So `blobUrl` keeps
meaning "the URL a browser on this site loads". One helper,
`photoDisplayUrls(row)` in lib/media.ts, does this mapping. It's shared by
`toMediaItem`, the picker query, and the attach actions' return values, so
nothing else reads the nullable `photos.blobUrl` directly.

- **Emails** (`lib/notifications.ts`, `lib/digest-send.ts`) use
  `media.sourceUrl` when it's set, since the gated proxy can't be loaded
  from an inbox. This is the same exception `youtubeStillUrl` makes.
- **`getTotalPhotoCount`** counts only rows where `blob_url IS NOT NULL`.
  The stat is about stored blobs.
- **`derefPhotos`** deletes the orphaned rows as before but calls `del()`
  only on blob URLs, never on a source URL.

## 3. Fetching safely: `lib/external-image.ts` (server-only)

One function does all outside fetches, both the check at add time and the
proxy route:

```ts
fetchExternalImage(url: string, conditional?: { etag?; lastModified? }): Promise<
  | { ok: true; status: 200; bytes: Buffer; contentType: string; etag?; lastModified? }
  | { ok: true; status: 304; etag?; lastModified? }
  | { ok: false; reason: "invalid-url" | "blocked-host" | "not-image" | "too-large" | "unreachable" }
>
```

- **The address check happens inside the connection itself** (Thinker
  BLOCKER 1). This is built on `node:http`/`node:https` `request()` with a
  custom `lookup` option. That lookup resolves the hostname, rejects the
  request if any resolved address is blocked, and hands back only checked
  addresses (IPv4 first). The address that was checked is therefore the
  address the socket connects to, on every hop, and TLS SNI still uses the
  hostname. So there's no window for a DNS-rebinding attack. That matters
  because a stored link gets refetched for as long as the post exists, and
  whoever controls that domain later isn't the author. The lookup handles
  both the `all: true` and single-address callback shapes, since Node's
  `autoSelectFamily` asks for the `all` form. No new dependency is needed.
- **Allowed addresses are public unicast only**, checked with a
  `net.BlockList`. Refused: `0.0.0.0/8`, `10/8`, `100.64/10`, `127/8`,
  `169.254/16`, `172.16/12`, `192.0.0/24`, `192.168/16`, `198.18/15`,
  multicast and reserved space (`224/3`); in IPv6, `::`, `::1`, `fc00::/7`,
  `fe80::/10`, `ff00::/8`, NAT64 `64:ff9b::/96`, 6to4 `2002::/16`, Teredo
  `2001::/32`, and IPv4-mapped or IPv4-compatible addresses, which are
  checked as the IPv4 address they embed. An IP-literal hostname goes
  through the same check.
- URL rules: only `http:`/`https:`, ports 80/443 (or none), no
  credentials in the URL, at most 2048 characters. Redirects are followed
  by hand, up to 3 hops. Each `Location` is resolved against the current
  URL and re-checked against every URL rule.
- Request headers: a generic descriptive `User-Agent`
  (`TravelBlogImageProxy/1.0 (private family blog)`, with no personal
  details), `Accept: image/avif,image/webp,image/*`, no `Referer`, and
  `If-None-Match`/`If-Modified-Since` when given.
- `Content-Type` (parameters stripped, lowercased) must be one of
  `image/jpeg|png|webp|gif|avif`, **and** the first bytes must match that
  format's file signature. SVG and anything else is refused.
- **Size cap 4 MB, fully buffered** (Thinker BLOCKER 2). Vercel Functions
  document a 4.5 MB response-body limit, and the docs don't make clear
  whether streamed responses are exempt. Buffering under 4 MB is safe
  either way. It also gives a real `Content-Length`, makes the signature
  check easy, and means a truncated 200 can never reach a browser cache.
  It checks `Content-Length` up front and aborts as soon as the count of
  bytes read passes the cap. A too-large image gets a message telling the
  author to link a smaller version. Wikimedia and most hosts offer
  resized URLs.
- **One 8 s deadline** (one AbortSignal) covers connecting, every redirect,
  and reading the body, so a slow drip-feed can't keep the function
  running.

Unit tests (constitution: non-trivial, security-relevant logic): the
address classifier (one case per blocked range, plus mapped-v6), the URL
rules, redirect resolution, the signature sniff, and the lookup wrapper.

## 4. Adding: `attachExternalImage(postId, rawUrl)`

This is a new Server Action in `lib/actions/media.ts`, shaped like
`attachVideo`:

1. `requireAuthor()`.
2. `fetchExternalImage(url)`. On failure, throw a friendly message per
   reason ("That link isn't an image", "That image is too large", and so
   on). The body is cancelled once validated, because only the check is
   needed here.
3. Insert into `photos { sourceUrl }`. On a 23505 conflict, reuse the
   existing row (the same race path as `insertPhoto`/`attachVideo`).
4. If this post already has the photo attached, return that attachment (the
   `attachExistingPhoto` guard). Otherwise call `attachAtNextPosition`.

**Link box** (`MediaManager.tsx`): it's relabeled "Add from a link", with
the placeholder "Paste a YouTube or image link…". If `parseYouTubeId`
matches, it calls `attachVideo` as today. Otherwise, if it's an http(s)
URL, it calls `attachExternalImage`, which is the authority. Otherwise it
shows an error right away: "That doesn't look like a YouTube or image
link." It goes through the same `mutationQueueRef` and pending/error state.
The duplicate-id skip that `handleAttachExisting` already does applies
here too.

## 5. Serving: `app/api/external-image/[photoId]/route.ts`

- It's gated by `proxy.ts` like every `/api` route except the listed
  exemptions, and it also calls `getSession()` and requires a logged-in
  role. That's the defense-in-depth rule from CLAUDE.md, which
  `video-still` doesn't follow today. Fixing that route is out of scope
  here; I'll mention it rather than touch it.
- It validates `photoId` as a UUID, looks up `photos.sourceUrl`, and returns
  404 if it's missing. **It never takes a URL from the request**, so the
  route can't be pointed at an arbitrary address.
- It returns the buffered bytes with a minimal set of headers. It never
  passes through `Set-Cookie`, a CSP, or anything else from upstream. What
  it sends: the normalized whitelisted `Content-Type`, `Content-Length`,
  `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src
  'none'; sandbox`, `ETag`/`Last-Modified` when upstream gave them, and
  `Cache-Control: private, max-age=86400`. The cache is private because the
  route is gated. It isn't `immutable`, because an outside host can change
  what a URL serves.
- It forwards the browser's `If-None-Match`/`If-Modified-Since` to
  upstream. An upstream 304 becomes a 304 here, so a daily revalidation is
  cheap.
- On upstream failure it returns 502 (or 404), with no body and
  `Cache-Control: no-store`, so a temporary failure doesn't get cached.
- Known and accepted: any logged-in reader can make the server refetch a
  stored link (only stored links, rate-limited in practice by the browser
  cache). Grid tiles load the original image, at most 4 MB, because there
  are no thumbnails. Those are the cost side of not hosting the image.

## 6. Placeholder on failure

`PostImage` currently has no error fallback, so a dead external image would
render as a broken-image icon. It gets an `onError` that swaps to the
existing `placeholderGradientFor` gradient, the pattern `VideoStill`
already uses. That needs `"use client"` and a `seed` prop. It defaults to
the `src` so call sites don't change. This applies to all photos, which is
harmless: a missing uploaded blob should degrade the same way. `onError`
may not fire for an image that fails before hydration, so a ref check on
mount (`complete && naturalWidth === 0`) backs it up. Verify with a hard
reload on a dead link.

## 7. The admin badge

There's a new `ExternalImageIcon` in `components/icons.tsx` (a small "image
with an arrow out" glyph). It's rendered at the bottom-left of a tile, as a
white-on-`black/50` circle about the size of the delete button, with
`title`/`aria-label` "Outside image from <host>". It appears only in:

- `MediaManager.tsx`'s grid tile, when `item.external` is true
- `PhotoPicker.tsx`'s tiles. The picker's photo shape gains `external`.

It isn't rendered anywhere a reader can reach, and isn't part of
`PostImage`.

## 8. Testing

- **Unit** (vitest): `isBlockedAddress`, the URL/scheme checks,
  `photoDisplayUrls`, and the redirect/size/type rejection paths in
  `fetchExternalImage`, with `fetch`/`dns` stubbed.
- **E2E**: an unauthenticated request to `/api/external-image/<id>` is
  refused. That's the security-critical path.
- **Manual** (E2E dev server + browser): paste a `.jpg`, an extensionless
  image URL, a YouTube link, a web page, and an SVG. Check the badge in the
  grid and picker and its absence on the post page, and that the network
  panel shows no request to the outside host. Use the picker into a
  gallery, delete, and check that the orphan is cleaned up.

## 9. Out of scope, noted

- `app/api/video-still` lacks its own in-route session check (§5).
- 012's About-page privacy note mentions only YouTube. Readers don't
  contact outside hosts, so nothing new needs saying.
- Version bump: minor (1.22.0).
