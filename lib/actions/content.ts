"use server";

import { requireAuthor } from "@/lib/require-author";
import { parseScheduledAt } from "@/lib/schedule-time";
import * as lifecycle from "@/lib/content-lifecycle";
import type { SaveContentState } from "@/lib/content-kind";

// Thin Server Action wrappers over lib/content-lifecycle.ts. Every export
// of a "use server" file is a callable endpoint, so each one does its own
// requireAuthor() first and then exactly one call into the plain module,
// which holds the logic (and reads an item's kind from its row, never from
// the caller). Don't add logic here, and never re-export a function from
// the module: that would publish it as an endpoint without this check.

export async function createDraftPost() {
  await requireAuthor();
  return lifecycle.createDraft("post");
}

export async function createDraftGallery() {
  await requireAuthor();
  return lifecycle.createDraft("gallery");
}

export async function publishContent(id: string) {
  await requireAuthor();
  return lifecycle.publish(id);
}

export async function unpublishContent(id: string) {
  await requireAuthor();
  return lifecycle.unpublish(id);
}

// For the admin list: schedules the draft as last saved. Input parsing
// belongs at the endpoint, so the module gets a Date.
export async function scheduleContent(
  id: string,
  formData: FormData,
): Promise<{ error?: string }> {
  await requireAuthor();

  const parsed = parseScheduledAt(formData.get("scheduledAt"), new Date());
  if (!parsed.ok) return { error: parsed.error };

  return lifecycle.schedule(id, parsed.at);
}

export async function cancelContentSchedule(id: string) {
  await requireAuthor();
  return lifecycle.cancelSchedule(id);
}

export async function saveOrPublishContent(
  id: string,
  _prevState: SaveContentState,
  formData: FormData,
): Promise<SaveContentState> {
  await requireAuthor();
  return lifecycle.save(id, formData);
}

export async function deleteContent(id: string) {
  await requireAuthor();
  return lifecycle.deleteContent(id);
}

export async function deleteIfEmptyDraft(id: string) {
  await requireAuthor();
  return lifecycle.deleteIfEmptyDraft(id);
}

export async function getContentRevision(id: string): Promise<number | null> {
  await requireAuthor();
  return lifecycle.getRevision(id);
}

export async function pinGallery(id: string) {
  await requireAuthor();
  return lifecycle.setGalleryPinned(id, true);
}

export async function unpinGallery(id: string) {
  await requireAuthor();
  return lifecycle.setGalleryPinned(id, false);
}
