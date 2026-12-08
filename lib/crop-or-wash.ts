// The post's media viewer is a fixed box (half the screen tall, full
// width), so most photos don't match its shape. A photo close enough to
// the box's shape is cropped to fill it; anything further off is shown
// whole over a colour wash made from itself. See DESIGN.md → Post Photos.

// The most of a photo the viewer may cut to fill its box, as a fraction of
// the photo. Chosen by Tim from real screenshots on 2026-12-08 (15% over
// 0% and 35%).
export const MAX_CROP = 0.15;

// Fraction of the photo that `object-fit: cover` cuts to fill the box.
export function cropFraction(boxRatio: number, imageRatio: number): number {
  return 1 - Math.min(boxRatio / imageRatio, imageRatio / boxRatio);
}

// Whether to crop (true) or show the whole photo over a wash (false).
// Unknown sizes (0, before the box or photo has been measured) don't crop,
// so nothing is ever cut by mistake.
export function shouldCrop(
  boxRatio: number,
  imageRatio: number,
  maxCrop: number = MAX_CROP,
): boolean {
  if (!(boxRatio > 0 && imageRatio > 0)) return false;
  // The epsilon absorbs floating-point error (1 - 0.85 is 0.15000000000000002),
  // so a photo exactly at the limit still crops.
  return cropFraction(boxRatio, imageRatio) <= maxCrop + 1e-9;
}
