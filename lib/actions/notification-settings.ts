"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { notificationSettings } from "@/lib/db/schema";
import { requireAuthor } from "@/lib/require-author";
import { getOrCreateSettings } from "@/lib/notification-settings";

export type CommentDigestFrequency = "off" | "instant" | "daily" | "weekly";

function isCommentFrequency(
  value: FormDataEntryValue | null,
): value is CommentDigestFrequency {
  return (
    value === "off" ||
    value === "instant" ||
    value === "daily" ||
    value === "weekly"
  );
}

function parseDay(value: FormDataEntryValue | null): number | null {
  if (typeof value !== "string") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 6 ? n : null;
}

export interface NotificationSettingsState {
  error?: string;
  success?: boolean;
}

export async function updateAuthorCommentSettings(
  _prevState: NotificationSettingsState,
  formData: FormData,
): Promise<NotificationSettingsState> {
  await requireAuthor();

  const frequency = formData.get("commentFrequency");
  if (!isCommentFrequency(frequency)) {
    return { error: "Choose a valid frequency." };
  }

  // Only meaningful for weekly — daily has no day to pick, and off/instant
  // don't run through the digest cron at all (003-subscriptions/plan.md
  // §2).
  let commentDigestDay: number | null = null;
  if (frequency === "weekly") {
    commentDigestDay = parseDay(formData.get("commentDigestDay"));
    if (commentDigestDay === null) {
      return { error: "Choose a day for the weekly digest." };
    }
  }

  await getOrCreateSettings();
  await db
    .update(notificationSettings)
    .set({ commentFrequency: frequency, commentDigestDay })
    .where(eq(notificationSettings.id, 1));

  revalidatePath("/admin/subscriptions");
  return { success: true };
}

export async function updateReaderDigestSchedule(
  _prevState: NotificationSettingsState,
  formData: FormData,
): Promise<NotificationSettingsState> {
  await requireAuthor();

  const day = parseDay(formData.get("readerDigestDay"));
  if (day === null) {
    return { error: "Choose a valid day." };
  }

  await getOrCreateSettings();
  await db
    .update(notificationSettings)
    .set({ readerDigestDay: day })
    .where(eq(notificationSettings.id, 1));

  revalidatePath("/admin/subscriptions");
  return { success: true };
}
