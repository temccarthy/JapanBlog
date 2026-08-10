import { heicTo, isHeic } from "heic-to";

const MAX_DIMENSION = 2000;
const JPEG_QUALITY = 0.85;

/**
 * Re-encodes a photo entirely client-side before upload: downscales to
 * ~2000px on the long edge and converts to JPEG. This single step fixes
 * three problems at once (plan.md §2) — HEIC won't render in most
 * browsers, phone-photo EXIF (which can carry GPS coordinates) is dropped
 * since canvas re-encoding never carries metadata forward, and downscaling
 * protects the storage quota. `imageOrientation: "from-image"` applies the
 * EXIF orientation as an actual pixel rotation before that metadata is
 * discarded — otherwise photos taken in portrait would end up sideways.
 *
 * Chrome/Firefox can't decode HEIC via createImageBitmap at all (only
 * Safari has OS-level HEIC support), so HEIC files are routed through
 * heic-to's WASM libheif decoder first, which produces an ImageBitmap that
 * feeds into the same downscale/encode path below. HEIF's rotate/mirror
 * transforms are container-level properties libheif applies as part of
 * normal decoding, unlike JPEG's separate EXIF orientation tag — no
 * additional orientation handling needed for that branch.
 */
export async function reEncodePhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = (await isHeic(file))
      ? await heicTo({ blob: file, type: "bitmap" })
      : await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(
      `This browser can't process "${file.name}" — try converting it to JPEG first.`,
    );
  }

  const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    throw new Error("Canvas 2D context is unavailable in this browser.");
  }

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Failed to re-encode image.")),
      "image/jpeg",
      JPEG_QUALITY,
    );
  });
}
