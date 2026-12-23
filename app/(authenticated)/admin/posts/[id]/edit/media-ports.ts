import { upload } from "@vercel/blob/client";
import {
  attachExistingPhoto,
  attachExternalImage,
  attachVideo,
  deleteMedia,
  findPhotoByHash,
  insertPhoto,
  reorderMedia,
} from "@/lib/actions/media";
import type { MediaPorts } from "@/lib/media-session";
import { describeMutationError } from "@/lib/mutation-error";
import { reEncodePhoto } from "@/lib/re-encode-photo";

// SHA-256, hex-encoded.
async function hashFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

// What lib/media-session.ts talks to in the real editor.
export const mediaPorts: MediaPorts = {
  hash: hashFile,
  findByHash: findPhotoByHash,
  encode: reEncodePhoto,
  upload: async (path, blob) => {
    const { url } = await upload(path, blob, {
      access: "public",
      handleUploadUrl: "/api/photos/upload",
    });
    return url;
  },
  insertPhoto,
  attachExisting: attachExistingPhoto,
  attachVideo,
  attachOutsideImage: attachExternalImage,
  reorder: reorderMedia,
  remove: deleteMedia,
  describeError: describeMutationError,
};
