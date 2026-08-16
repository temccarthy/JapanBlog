import { heicTo, isHeic } from "heic-to";

const MAX_DIMENSION = 2000;
const JPEG_QUALITY = 0.85;

// Covers the largest thumbnail-sized spot in the UI (PhotoManager's grid
// tiles, ~200px logical) at up to 3x DPR, with headroom to spare for the
// smaller ones (68px timeline rows, 36px admin rows).
const THUMB_MAX_DIMENSION = 640;
const THUMB_JPEG_QUALITY = 0.8;

function drawScaled(bitmap: ImageBitmap, maxDimension: number): HTMLCanvasElement {
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable in this browser.");
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  return canvas;
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Failed to re-encode image.")),
      "image/jpeg",
      quality,
    );
  });
}

export interface ReEncodedPhoto {
  full: Blob;
  thumb: Blob;
}

/**
 * Re-encodes a photo entirely client-side before upload, producing two
 * JPEGs from a single decode: a full ~2000px version and a ~640px
 * thumbnail for list/grid contexts that never need full resolution. This
 * single step fixes three problems at once (plan.md §2) — HEIC won't
 * render in most browsers, phone-photo EXIF (which can carry GPS
 * coordinates) is dropped since canvas re-encoding never carries metadata
 * forward, and downscaling protects the storage quota.
 * `imageOrientation: "from-image"` applies the EXIF orientation as an
 * actual pixel rotation before that metadata is discarded — otherwise
 * photos taken in portrait would end up sideways.
 *
 * Chrome/Firefox can't decode HEIC via createImageBitmap at all (only
 * Safari has OS-level HEIC support), so HEIC files are routed through
 * heic-to's WASM libheif decoder first, which produces an ImageBitmap that
 * feeds into the same downscale/encode path below. HEIF's rotate/mirror
 * transforms are container-level properties libheif applies as part of
 * normal decoding, unlike JPEG's separate EXIF orientation tag — no
 * additional orientation handling needed for that branch.
 */
export async function reEncodePhoto(file: File): Promise<ReEncodedPhoto> {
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

  try {
    const fullCanvas = drawScaled(bitmap, MAX_DIMENSION);
    const thumbCanvas = drawScaled(bitmap, THUMB_MAX_DIMENSION);
    const [full, thumb] = await Promise.all([
      canvasToJpeg(fullCanvas, JPEG_QUALITY),
      canvasToJpeg(thumbCanvas, THUMB_JPEG_QUALITY),
    ]);
    return { full, thumb };
  } finally {
    bitmap.close();
  }
}
