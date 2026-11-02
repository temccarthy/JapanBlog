"use server";

import {
  createDraftContent,
  saveOrPublishContent,
  publishContent,
  unpublishContent,
  scheduleContent,
  cancelSchedule,
  deleteContent,
  deleteIfEmptyDraft as deleteIfEmptyDraftContent,
  type SaveContentState,
} from "@/lib/actions/content";

export type SavePostState = SaveContentState;

// A "use server" file's exports must each be a literal async function
// declaration — Next rejects a bare re-export (`export { x } from ...`)
// even though it points at another Server Action, so this one-line
// wrapper is required, not just stylistic consistency with the others
// below.
export async function deleteIfEmptyDraft(id: string) {
  return deleteIfEmptyDraftContent(id);
}

export async function createDraftPost() {
  return createDraftContent("post");
}

export async function publishPost(id: string) {
  return publishContent("post", id);
}

export async function unpublishPost(id: string) {
  return unpublishContent("post", id);
}

export async function saveOrPublishPost(
  id: string,
  prevState: SavePostState,
  formData: FormData,
): Promise<SavePostState> {
  return saveOrPublishContent("post", id, prevState, formData);
}

export async function deletePost(id: string) {
  return deleteContent("post", id);
}

export async function schedulePost(id: string, formData: FormData) {
  return scheduleContent("post", id, formData);
}

export async function cancelPostSchedule(id: string) {
  return cancelSchedule("post", id);
}
