import { existsSync } from "node:fs";
if (existsSync(".env.e2e")) process.loadEnvFile(".env.e2e");

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../../lib/db/schema";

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
  await testDb.delete(schema.photos);
  await testDb.delete(schema.posts);
  // Not FK-linked to posts (it's keyed by IP, not post), so post deletion
  // doesn't cascade it away — needs its own explicit clear.
  await testDb.delete(schema.commentAttempts);
}

export async function createTestPost(overrides: {
  title: string;
  body?: string;
  published?: boolean;
}) {
  const [post] = await testDb
    .insert(schema.posts)
    .values({
      title: overrides.title,
      body: overrides.body ?? "",
      publishedAt: overrides.published === false ? null : new Date(),
    })
    .returning();
  return post;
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
