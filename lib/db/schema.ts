import {
  type AnyPgColumn,
  boolean,
  check,
  doublePrecision,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { customAlphabet } from "nanoid";

// Excludes 0/O/1/I/l — the id shows up in URLs sent to friends and family,
// so it needs to survive being read aloud or retyped without ambiguity.
const generatePostId = customAlphabet(
  "23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ",
  8,
);

export const posts = pgTable("posts", {
  id: text("id").primaryKey().$defaultFn(generatePostId),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  // Set when a published item is moved back to drafts (publishedAt goes
  // null), so publishing it again restores its original date instead of
  // re-dating it to today and jumping it to the top of the timeline.
  originalPublishedAt: timestamp("original_published_at", {
    withTimezone: true,
  }),
  // The moment this draft publishes on its own, or null. Only ever set while
  // publishedAt is null; cleared when the item publishes or the schedule is
  // cancelled (013-scheduled-posts/plan.md §2).
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  // When a published gallery was pinned to the top of the Galleries tab, or
  // null. Later pins sort first; cleared on unpublish
  // (014-pinned-galleries/plan.md §1).
  pinnedAt: timestamp("pinned_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  // Author-facing checkbox on the edit form — when set, this post never
  // triggers reader post-notifications (003-subscriptions/plan.md §2).
  skipNotification: boolean("skip_notification").notNull().default(false),
  // Not a display field. An atomic claim marker, separate from
  // publishedAt's own COALESCE-based update: whichever publish call sets
  // this from null is the one responsible for sending the publish
  // notification, exactly once, even under a concurrent double-click
  // (003-subscriptions/plan.md §5).
  notifiedAt: timestamp("notified_at", { withTimezone: true }),
  // 'post' | 'gallery' (010-galleries/plan.md §1a) — a gallery is a `posts`
  // row like any other, so comments/notifications/subscriptions keep
  // working against it unmodified. Post-only fields (body, location) are
  // simply unused/null for a gallery row rather than needing conditional
  // columns — none of them required a schema change to accommodate this.
  kind: text("kind").notNull().default("post"),
  // Bumped by one on every content save (title, body, locations,
  // notification setting) and checked by the next one, so a tab that loaded
  // an older version can't overwrite newer writing from another device
  // (015-edit-conflicts/plan.md §1-2). Not updatedAt: publish/schedule/
  // unpublish bump that too, which would flag false conflicts.
  revision: integer("revision").notNull().default(0),
});

// A Location (011-multiple-post-locations/plan.md §1) — a post has zero or
// more, ordered by `position`; `position = 0` is the post's primary, shown
// everywhere a location label is rendered as text (008-post-locations's
// single-location display, unchanged). Unlike 008's now-removed columns on
// `posts`, every field here is notNull: as its own row, a location either
// exists (coordinate + label together) or doesn't, so the all-or-nothing
// invariant is carried by the schema itself rather than only enforced at
// the Server Action boundary. `onDelete: "cascade"` because a location has
// no life of its own outside its post, same as post_media/comments.
export const postLocations = pgTable("post_locations", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: text("post_id")
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" }),
  latitude: doublePrecision("latitude").notNull(),
  longitude: doublePrecision("longitude").notNull(),
  locationLabel: text("location_label").notNull(),
  position: integer("position").notNull(),
});

// A Photo is referenced by any number of posts/galleries via post_media
// below, and outlives any one of them being deleted (010-galleries/
// plan.md §1b) — it used to be owned by a single post directly (a
// `postId`/`position` pair on this table), until that ownership moved to
// post_media and scripts/backfill-photo-hashes.ts hashed every
// pre-existing row.
//
// A Photo's bytes live in exactly one place: Vercel Blob (an upload —
// blobUrl + contentHash set) or an outside URL the author pasted (an
// external image — sourceUrl set, 016-external-images/plan.md §1). Unlike
// post_media's photoId/videoId, this exactly-one-of rule IS enforced by the
// DB (the two CHECKs below): blob_url/content_hash used to be NOT NULL, and
// relaxing them shouldn't take away a guarantee every upload already had.
export const photos = pgTable(
  "photos",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    blobUrl: text("blob_url"),
    // Nullable: photos uploaded before this column existed have no
    // thumbnail and fall back to blobUrl at every read site — not worth a
    // backfill migration for a handful of old photos. Always null for an
    // external image (no thumbnails are made of those).
    thumbUrl: text("thumb_url"),
    // SHA-256 of the originally-uploaded file's bytes, hex-encoded — lets
    // insertPhoto silently reuse an existing blob instead of storing a
    // byte-identical duplicate (010-galleries/plan.md §2).
    contentHash: text("content_hash").unique(),
    // The pasted outside link, for an external image only. Unique, so the
    // same link added to a second post reuses this row — the role
    // contentHash plays for uploads.
    sourceUrl: text("source_url").unique(),
  },
  (table) => [
    check(
      "photos_blob_xor_source",
      sql`(${table.blobUrl} IS NULL) <> (${table.sourceUrl} IS NULL)`,
    ),
    check(
      "photos_hash_iff_blob",
      sql`(${table.contentHash} IS NULL) = (${table.blobUrl} IS NULL)`,
    ),
  ],
);

// A Video is a reference to a YouTube video — an id plus its derived still
// image, no bytes of its own (012-video-support/plan.md §1). Like a Photo it
// can be referenced by any number of posts/galleries via post_media below
// and outlives any one of them being deleted; `youtubeId` plays the role
// `photos.contentHash` plays for photos, so pasting the same video into a
// second post reuses this row instead of storing it twice.
export const videos = pgTable("videos", {
  id: uuid("id").primaryKey().defaultRandom(),
  youtubeId: text("youtube_id").notNull().unique(),
});

// The link between a post/gallery and a Photo or Video it displays — shared
// by both kinds (a gallery is itself a `posts` row) rather than a separate
// gallery_photos table, since the join logic is identical either way
// (010-galleries/plan.md §1b). Carries this post/gallery's own display
// order for the item, independent of any order the same photo/video has
// elsewhere it's also referenced. Renamed from post_photos to post_media
// when video support generalized it (012-video-support/plan.md §1):
// exactly one of photoId/videoId is set on any row, and which one is set IS
// the item's type — there is deliberately no `kind` column, since a third
// field saying "photo"/"video" alongside two nullable FKs would be a second
// source of truth that can disagree with them. The invariant is carried by
// lib/actions/media.ts being the only writer, and by the read helper in
// lib/posts.ts dropping — loudly — any row satisfying neither branch.
export const postMedia = pgTable("post_media", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: text("post_id")
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" }),
  // No onDelete cascade — a Photo/Video outliving any one post/gallery is
  // the point. Orphan cleanup is reference-counted app code (lib/actions/
  // media-refs.ts's derefPhotos/derefVideos), not a DB-level cascade.
  photoId: uuid("photo_id").references(() => photos.id),
  videoId: uuid("video_id").references(() => videos.id),
  position: integer("position").notNull(),
});

export const comments = pgTable("comments", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: text("post_id")
    .notNull()
    .references(() => posts.id, { onDelete: "cascade" }),
  // Null = top-level comment. Set = a reply, and always points at a
  // top-level comment, never at another reply (005-threading/plan.md §2's
  // one-level-nesting invariant, enforced at write time in
  // lib/actions/comments.ts, not just by this column's shape).
  parentId: uuid("parent_id").references(
    (): AnyPgColumn => comments.id,
    { onDelete: "cascade" },
  ),
  authorName: text("author_name").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  // Set instead of deleting the row when deleteComment is called on a
  // comment that still has replies — keeps those replies attached and
  // visible, per 005-threading/plan.md §1. Null means never deleted.
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  // Stamped server-side from the session role at creation time (never
  // trust the free-text authorName field for this — any reader could type
  // "Tim") — lets the UI badge the author's own replies.
  byAuthor: boolean("by_author").notNull().default(false),
  // Null = unread, for the author's notification bell (009-comment-
  // notifications/plan.md §1). Stamped at insert time for the author's own
  // comments/replies (they already know about their own words), left null
  // for reader-authored rows — so every "unread" query is just `readAt IS
  // NULL`, with no separate byAuthor check needed to keep the author's own
  // comments out of their own notification list.
  readAt: timestamp("read_at", { withTimezone: true }),
});

// One row per comment-post attempt, IP + timestamp only — the anti-spam
// check in lib/actions/comments.ts counts recent rows for the requester's
// IP before allowing another comment. Comments have no reader identity to
// key off (name is free text), so IP is the only signal available, same
// as 001-japan-blog-mvp/plan.md's (unused, Firewall covered login instead)
// fallback rate limiter design. Pruned on every write so it can't grow
// unbounded.
export const commentAttempts = pgTable("comment_attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  ip: text("ip").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Reader post-notification subscriptions. No reader-account link (see
// 003-subscriptions/spec.md's Non-Goals) — the management token is the
// entire credential for that subscriber's self-service page, not a
// session. Unsubscribing (self-service or author-deleted) hard-deletes
// the row rather than soft-deleting; there's no reply-thread-shaped
// reason to keep it around the way comments.deletedAt does.
export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Always stored trimmed + lowercased (normalized at the Server Action
  // boundary), so a plain unique constraint is enough — no functional
  // index needed.
  email: text("email").notNull().unique(),
  // 'immediate' | 'weekly', validated at the application layer — this
  // schema has no precedent of DB CHECK constraints or pgEnum, so this
  // doesn't introduce one.
  frequency: text("frequency").notNull().default("immediate"),
  // crypto.randomBytes(32).toString("base64url") — see
  // lib/subscription-token.ts. Unguessable, the sole credential for
  // /subscriptions/manage.
  managementToken: text("management_token").notNull().unique(),
  // Null until double opt-in completes.
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// One row per subscribe-form attempt, mirrors commentAttempts exactly —
// same IP-based abuse guard shape as comments (003-subscriptions/plan.md
// §8), pruned on every write so it can't grow unbounded.
export const subscriptionAttempts = pgTable("subscription_attempts", {
  id: uuid("id").primaryKey().defaultRandom(),
  ip: text("ip").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Deliberate singleton — always exactly one row (id fixed at 1), fetched
// via lib/notification-settings.ts's getOrCreateSettings() rather than a
// seed migration (no precedent for those in this codebase). Holds the
// author's own comment-notification preference plus both digest
// schedules. There's no "send time" field: Vercel Hobby cron only
// guarantees a single fixed daily check (003-subscriptions/plan.md §6),
// so day-of-week is the only real, honest thing to expose as
// author-configurable here.
export const notificationSettings = pgTable("notification_settings", {
  id: integer("id").primaryKey().default(1),
  // 'off' | 'instant' | 'daily' | 'weekly' — collapses "subscribed?" and
  // "how often?" into one field ('off' is unsubscribed), rather than a
  // separate boolean that could disagree with it.
  commentFrequency: text("comment_frequency").notNull().default("instant"),
  // 0-6 (Sunday-Saturday), only meaningful when commentFrequency='weekly'.
  commentDigestDay: integer("comment_digest_day"),
  lastCommentDigestSentAt: timestamp("last_comment_digest_sent_at", {
    withTimezone: true,
  }),
  readerDigestDay: integer("reader_digest_day").notNull().default(1),
  lastReaderDigestSentAt: timestamp("last_reader_digest_sent_at", {
    withTimezone: true,
  }),
});
