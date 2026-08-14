import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { notificationSettings } from "@/lib/db/schema";

// Deliberate singleton — always exactly one row, id fixed at 1
// (003-subscriptions/plan.md §2). Created lazily on first read/write
// rather than a seed migration, since this codebase has no precedent for
// data-seeding migrations.
export async function getOrCreateSettings() {
  const [existing] = await db
    .select()
    .from(notificationSettings)
    .where(eq(notificationSettings.id, 1));
  if (existing) return existing;

  const [created] = await db
    .insert(notificationSettings)
    .values({ id: 1 })
    .onConflictDoNothing()
    .returning();
  if (created) return created;

  // Lost a race with a concurrent first-read elsewhere — the other
  // caller's insert already landed, so re-select rather than retry the
  // insert into a now-guaranteed conflict.
  const [row] = await db
    .select()
    .from(notificationSettings)
    .where(eq(notificationSettings.id, 1));
  return row;
}
