import { existsSync } from "node:fs";
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../../lib/db/schema";

const url = process.env.E2E_DATABASE_URL;
if (!url) {
  throw new Error(
    "E2E_DATABASE_URL is not set in .env.local — needs a throwaway Neon " +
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
