import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "../../lib/db/schema";
import { testHelpers } from "../shared/test-helpers";
import { testDatabaseUrl } from "./database-url";

// Deliberately separate from lib/db/index.ts, which reads DATABASE_URL (the
// real production database) — this only ever uses E2E_DATABASE_URL.
export const testDb = drizzle(neon(testDatabaseUrl()), { schema });

export const {
  resetDb,
  createTestPost,
  createTestPosts,
  createTestPhoto,
  createTestGallery,
  createTestSubscription,
  createTestComment,
} = testHelpers(testDb);
