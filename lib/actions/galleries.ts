"use server";

import {
  createDraftContent,
  saveOrPublishContent,
  publishContent,
  unpublishContent,
  deleteContent,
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
