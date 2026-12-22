import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
if (existsSync(".env.e2e")) process.loadEnvFile(".env.e2e");

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq } from "drizzle-orm";
import * as schema from "../../lib/db/schema";
import { generateSubscriptionToken } from "../../lib/subscription-token";

const url = process.env.E2E_DATABASE_URL;
if (!url) {
  throw new Error(
    "E2E_DATABASE_URL is not set in .env.e2e — needs a throwaway Neon " +
      "branch's connection string, kept separate from the real DATABASE_URL.",
  );
}

// Deliberately separate from lib/db/index.ts, which reads DATABASE_URL (the
// real production database) — this always points at the throwaway test
// branch, regardless of what the app server under test is configured with.
export const testDb = drizzle(neon(url), { schema });

export async function resetDb() {
  // One batched request (a single transaction, statements in order) instead
  // of seven sequential round-trips to the remote Neon branch — the round
  // trips were most of this helper's ~1.5s.
  await testDb.batch([
    // posts first — cascades away post_media rows, which is required before
    // photos itself can be cleared (photos has no cascade from post_media,
    // deliberately, since a photo can outlive any one post/gallery —
    // 010-galleries/plan.md §1b).
    testDb.delete(schema.posts),
    testDb.delete(schema.photos),
    // Videos, like photos, outlive posts (no cascade from post_media).
    testDb.delete(schema.videos),
    // None of these are FK-linked to posts, so post deletion doesn't cascade
    // them away — each needs its own explicit clear.
    testDb.delete(schema.commentAttempts),
    testDb.delete(schema.subscriptions),
    testDb.delete(schema.subscriptionAttempts),
    // notificationSettings is a fixed-id singleton (003-subscriptions/plan.md
    // §2), not something to delete — reset to defaults instead, so a
    // previous test's changes (e.g. commentFrequency) can't leak into the
    // next one.
    testDb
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

export async function createTestPost(overrides: {
  title: string;
  body?: string;
  published?: boolean;
  scheduledAt?: Date;
}) {
  const [post] = await testDb
    .insert(schema.posts)
    .values({
      title: overrides.title,
      body: overrides.body ?? "",
      publishedAt: overrides.published === false ? null : new Date(),
      scheduledAt: overrides.scheduledAt ?? null,
    })
    .returning();
  return post;
}

// Many published posts in one request. The first title is the oldest, so it
// comes last in a newest-first list; timestamps are a second apart so the
// order is explicit, not left to how fast the inserts ran.
export async function createTestPosts(titles: string[]) {
  const base = Date.now() - titles.length * 1000;
  const rows = await testDb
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
export async function createTestPhoto(overrides: { postId: string; position?: number }) {
  // One batched request: the id is generated here so the post_media row can
  // reference the photo without waiting on the first insert's RETURNING.
  const id = randomUUID();
  const [photoRows] = await testDb.batch([
    testDb
      .insert(schema.photos)
      .values({
        id,
        blobUrl: `https://e2e-fixture.public.blob.vercel-storage.com/${Date.now()}.jpg`,
        contentHash: `e2e-fixture-${Date.now()}-${Math.random()}`,
      })
      .returning(),
    testDb.insert(schema.postMedia).values({
      postId: overrides.postId,
      photoId: id,
      position: overrides.position ?? 0,
    }),
  ]);
  return photoRows[0];
}

export async function createTestGallery(overrides: {
  title: string;
  body?: string;
  published?: boolean;
  scheduledAt?: Date;
}) {
  const [gallery] = await testDb
    .insert(schema.posts)
    .values({
      title: overrides.title,
      body: overrides.body ?? "",
      kind: "gallery",
      publishedAt: overrides.published === false ? null : new Date(),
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
export async function createTestSubscription(overrides: {
  email?: string;
  frequency?: "immediate" | "weekly";
  confirmed?: boolean;
}) {
  const [subscription] = await testDb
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
export async function createTestComment(overrides: {
  postId: string;
  parentId?: string;
  authorName?: string;
  body?: string;
  byAuthor?: boolean;
}) {
  const [comment] = await testDb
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
