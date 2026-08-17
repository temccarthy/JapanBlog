import { describe, expect, it } from "vitest";
import { parseLocationFields } from "@/lib/location";

describe("parseLocationFields", () => {
  it("returns null location when all three fields are absent", () => {
    const result = parseLocationFields({ latitude: null, longitude: null, locationLabel: null });
    expect(result).toEqual({ ok: true, location: null });
  });

  it("accepts a valid, complete triple", () => {
    const result = parseLocationFields({
      latitude: "32.9",
      longitude: "130.3",
      locationLabel: "Nagasaki, Japan",
    });
    expect(result).toEqual({
      ok: true,
      location: { latitude: 32.9, longitude: 130.3, locationLabel: "Nagasaki, Japan" },
    });
  });

  it("trims the label", () => {
    const result = parseLocationFields({
      latitude: "32.9",
      longitude: "130.3",
      locationLabel: "  Nagasaki, Japan  ",
    });
    expect(result.ok && result.location?.locationLabel).toBe("Nagasaki, Japan");
  });

  it("rejects a partial triple (label missing)", () => {
    const result = parseLocationFields({ latitude: "32.9", longitude: "130.3", locationLabel: null });
    expect(result.ok).toBe(false);
  });

  it("rejects a partial triple (coordinates missing)", () => {
    const result = parseLocationFields({
      latitude: null,
      longitude: null,
      locationLabel: "Nagasaki, Japan",
    });
    expect(result.ok).toBe(false);
  });

  it("rejects a whitespace-only label", () => {
    const result = parseLocationFields({ latitude: "32.9", longitude: "130.3", locationLabel: "   " });
    expect(result.ok).toBe(false);
  });

  it("rejects out-of-range latitude", () => {
    const result = parseLocationFields({ latitude: "91", longitude: "130.3", locationLabel: "X" });
    expect(result.ok).toBe(false);
  });

  it("rejects out-of-range longitude", () => {
    const result = parseLocationFields({ latitude: "32.9", longitude: "-181", locationLabel: "X" });
    expect(result.ok).toBe(false);
  });

  it("rejects non-numeric coordinates", () => {
    const result = parseLocationFields({ latitude: "abc", longitude: "130.3", locationLabel: "X" });
    expect(result.ok).toBe(false);
  });

  it("accepts boundary values", () => {
    const result = parseLocationFields({ latitude: "-90", longitude: "180", locationLabel: "X" });
    expect(result.ok).toBe(true);
  });
});
