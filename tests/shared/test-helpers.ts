// Test rows written straight into a database, shared by the browser tests
// (tests/e2e/db-helpers.ts) and the database tests (tests/db).
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "../../lib/db/schema";
import { generateSubscriptionToken } from "../../lib/subscription-token";

export function testHelpers(db: NeonHttpDatabase<typeof schema>) {
  async function resetDb() {
    // One batched request (a single transaction, statements in order) instead
    // of seven sequential round-trips — in the Neon check, the round trips were
    // most of this helper's ~1.5s.
    await db.batch([
      // posts first — cascades away post_media rows, which is required before
      // photos itself can be cleared (photos has no cascade from post_media,
      // deliberately, since a photo can outlive any one post/gallery —
      // 010-galleries/plan.md §1b).
      db.delete(schema.posts),
      db.delete(schema.photos),
      // Videos, like photos, outlive posts (no cascade from post_media).
      db.delete(schema.videos),
      // None of these are FK-linked to posts, so post deletion doesn't cascade
      // them away — each needs its own explicit clear.
      db.delete(schema.commentAttempts),
      db.delete(schema.subscriptions),
      db.delete(schema.subscriptionAttempts),
      // notificationSettings is a fixed-id singleton (003-subscriptions/plan.md
      // §2), not something to delete — reset to defaults instead, so a
      // previous test's changes (e.g. commentFrequency) can't leak into the
      // next one.
      db
        .update(schema.notificationSettings)
        .set({
          commentFrequency: "instant",
          commentDigestDay: null,
          lastCommentDigestSentAt: null,
          readerDigestDay: 1,
          lastReaderDigestSentAt: null,
        })
        .where(eq(schema.notificationSettings.id, 1)),
    ]);
  }

  // "Now", but never the same twice: two inserts can land in one millisecond on a
  // local database, and posts tied on publishedAt are listed by their random id.
  let lastPublishedAt = 0;
  function publishedNow() {
    lastPublishedAt = Math.max(Date.now(), lastPublishedAt + 1);
    return new Date(lastPublishedAt);
  }

  async function createTestPost(overrides: {
    title: string;
    body?: string;
    published?: boolean;
    scheduledAt?: Date;
  }) {
    const [post] = await db
      .insert(schema.posts)
      .values({
        title: overrides.title,
        body: overrides.body ?? "",
        publishedAt: overrides.published === false ? null : publishedNow(),
        scheduledAt: overrides.scheduledAt ?? null,
      })
      .returning();
    return post;
  }

  // Many published posts in one request. The first title is the oldest, so it
  // comes last in a newest-first list; timestamps are a second apart so the
  // order is explicit, not left to how fast the inserts ran.
  async function createTestPosts(titles: string[]) {
    const base = Date.now() - titles.length * 1000;
    const rows = await db
      .insert(schema.posts)
      .values(
        titles.map((title, i) => ({
          title,
          body: "",
          publishedAt: new Date(base + i * 1000),
          scheduledAt: null,
        })),
      )
      .returning();
    return titles.map((title) => rows.find((r) => r.title === title)!);
  }

  // Inserts a photo + its post_media link directly, bypassing the real
  // upload pipeline (Vercel Blob) — this test environment has no Blob
  // credentials, same as it has no real Resend credentials for email.
  // blobUrl is a fake but domain-valid (next.config.ts's remotePatterns)
  // URL — the image itself 404s, which is fine for tests that only check
  // DOM structure (title, selection state), not that the pixels load.
  async function createTestPhoto(overrides: { postId: string; position?: number }) {
    // One batched request: the id is generated here so the post_media row can
    // reference the photo without waiting on the first insert's RETURNING.
    const id = randomUUID();
    const [photoRows] = await db.batch([
      db
        .insert(schema.photos)
        .values({
          id,
          blobUrl: `https://e2e-fixture.public.blob.vercel-storage.com/${Date.now()}.jpg`,
          contentHash: `e2e-fixture-${Date.now()}-${Math.random()}`,
        })
        .returning(),
      db.insert(schema.postMedia).values({
        postId: overrides.postId,
        photoId: id,
        position: overrides.position ?? 0,
      }),
    ]);
    return photoRows[0];
  }

  async function createTestGallery(overrides: {
    title: string;
    body?: string;
    published?: boolean;
    scheduledAt?: Date;
  }) {
    const [gallery] = await db
      .insert(schema.posts)
      .values({
        title: overrides.title,
        body: overrides.body ?? "",
        kind: "gallery",
        publishedAt: overrides.published === false ? null : publishedNow(),
        scheduledAt: overrides.scheduledAt ?? null,
      })
      .returning();
    return gallery;
  }

  // Inserts directly rather than through subscribe() — bypasses the
  // confirmation email entirely (the test-run webServer has no real Resend
  // credentials, see playwright.config.ts), the same way createTestPost
  // bypasses the create-draft form. Returns the token so a test can drive
  // /subscriptions/confirm or /subscriptions/manage with it directly.
  async function createTestSubscription(overrides: {
    email?: string;
    frequency?: "immediate" | "weekly";
    confirmed?: boolean;
  }) {
    const [subscription] = await db
      .insert(schema.subscriptions)
      .values({
        email: overrides.email ?? `test-subscriber-${Date.now()}@example.com`,
        frequency: overrides.frequency ?? "immediate",
        managementToken: generateSubscriptionToken(),
        confirmedAt: overrides.confirmed === false ? null : new Date(),
      })
      .returning();
    return subscription;
  }

  // Inserts directly rather than through createComment — this is fixture
  // setup for a test that exercises deleteComment (or the rendered list),
  // not a test of comment creation itself, so it bypasses sanitization/rate
  // limiting the same way createTestPost bypasses the post-creation form.
  async function createTestComment(overrides: {
    postId: string;
    parentId?: string;
    authorName?: string;
    body?: string;
    byAuthor?: boolean;
  }) {
    const [comment] = await db
      .insert(schema.comments)
      .values({
        postId: overrides.postId,
        parentId: overrides.parentId ?? null,
        authorName: overrides.authorName ?? "Test Commenter",
        body: overrides.body ?? "Test comment body",
        byAuthor: overrides.byAuthor ?? false,
      })
      .returning();
    return comment;
  }

  return {
    resetDb,
    createTestPost,
    createTestPosts,
    createTestPhoto,
    createTestGallery,
    createTestSubscription,
    createTestComment,
  };
}
