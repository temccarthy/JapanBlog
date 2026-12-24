// The shared row helpers, on this test file's own database.
import { db } from "@/lib/db";
import { notificationSettings } from "@/lib/db/schema";
import { getOrCreateSettings } from "@/lib/notification-settings";
import { testHelpers } from "../shared/test-helpers";
import { resetFakes } from "./fakes";

export const helpers = testHelpers(db);

export const DAY_MS = 24 * 60 * 60 * 1000;
export const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

export async function setSettings(values: Partial<typeof notificationSettings.$inferInsert>) {
  await getOrCreateSettings();
  await db.update(notificationSettings).set(values);
}

export async function startClean() {
  resetFakes();
  await getOrCreateSettings();
  await helpers.resetDb();
}
