import { describe, expect, it } from "vitest";
import { cropFraction, MAX_CROP, shouldCrop } from "@/lib/crop-or-wash";

describe("cropFraction", () => {
  it("is zero when the shapes match", () => {
    expect(cropFraction(3 / 2, 3 / 2)).toBe(0);
  });

  it("is the same whichever side is wider", () => {
    expect(cropFraction(2, 1)).toBeCloseTo(0.5);
    expect(cropFraction(1, 2)).toBeCloseTo(0.5);
  });
});

describe("shouldCrop", () => {
  // Real viewer boxes measured in the prototype: phone 358 × 332, laptop 1104 × 360.
  const phone = 358 / 332;
  const laptop = 1104 / 360;

  it("crops a photo that only loses a little", () => {
    // A square photo in the phone box loses about 7%.
    expect(shouldCrop(phone, 1)).toBe(true);
  });

  it("washes a 4:3 landscape on a phone (about 19% would be cut)", () => {
    expect(shouldCrop(phone, 4 / 3)).toBe(false);
  });

  it("washes a portrait on a laptop", () => {
    expect(shouldCrop(laptop, 3 / 4)).toBe(false);
  });

  it("crops a 3:1 panorama on a laptop", () => {
    expect(shouldCrop(laptop, 3)).toBe(true);
  });

  it("crops at exactly the limit, not past it", () => {
    expect(shouldCrop(1, 1 / (1 - MAX_CROP))).toBe(true);
    expect(shouldCrop(1, 1 / (1 - MAX_CROP - 0.01))).toBe(false);
  });

  it("never crops before both sizes are known", () => {
    expect(shouldCrop(0, 4 / 3)).toBe(false);
    expect(shouldCrop(phone, 0)).toBe(false);
    expect(shouldCrop(Number.NaN, 4 / 3)).toBe(false);
  });
});
