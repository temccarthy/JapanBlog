"use server";

import {
  createDraftContent,
  saveOrPublishContent,
  publishContent,
  unpublishContent,
  scheduleContent,
  cancelSchedule,
  deleteContent,
  setGalleryPinned,
  type SaveContentState,
} from "@/lib/actions/content";

export type SaveGalleryState = SaveContentState;

export async function createDraftGallery() {
  return createDraftContent("gallery");
}

export async function publishGallery(id: string) {
  return publishContent("gallery", id);
}

export async function unpublishGallery(id: string) {
  return unpublishContent("gallery", id);
}

export async function saveOrPublishGallery(
  id: string,
  prevState: SaveGalleryState,
  formData: FormData,
): Promise<SaveGalleryState> {
  return saveOrPublishContent("gallery", id, prevState, formData);
}

export async function deleteGallery(id: string) {
  return deleteContent("gallery", id);
}

export async function scheduleGallery(id: string, formData: FormData) {
  return scheduleContent("gallery", id, formData);
}

export async function cancelGallerySchedule(id: string) {
  return cancelSchedule("gallery", id);
}

export async function pinGallery(id: string) {
  return setGalleryPinned(id, true);
}

export async function unpinGallery(id: string) {
  return setGalleryPinned(id, false);
}
