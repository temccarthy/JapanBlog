import { describe, expect, it } from "vitest";
import { parseLocationList } from "@/lib/location";

describe("parseLocationList", () => {
  it("returns an empty list when all three arrays are empty", () => {
    const result = parseLocationList({ latitudes: [], longitudes: [], locationLabels: [] });
    expect(result).toEqual({ ok: true, locations: [] });
  });

  it("accepts a single valid, complete entry", () => {
    const result = parseLocationList({
      latitudes: ["32.9"],
      longitudes: ["130.3"],
      locationLabels: ["Nagasaki, Japan"],
    });
    expect(result).toEqual({
      ok: true,
      locations: [{ latitude: 32.9, longitude: 130.3, locationLabel: "Nagasaki, Japan" }],
    });
  });

  it("accepts several entries and preserves submitted order", () => {
    const result = parseLocationList({
      latitudes: ["32.9", "35.0"],
      longitudes: ["130.3", "139.0"],
      locationLabels: ["Nagasaki, Japan", "Tokyo, Japan"],
    });
    expect(result).toEqual({
      ok: true,
      locations: [
        { latitude: 32.9, longitude: 130.3, locationLabel: "Nagasaki, Japan" },
        { latitude: 35.0, longitude: 139.0, locationLabel: "Tokyo, Japan" },
      ],
    });
  });

  it("trims each label", () => {
    const result = parseLocationList({
      latitudes: ["32.9"],
      longitudes: ["130.3"],
      locationLabels: ["  Nagasaki, Japan  "],
    });
    expect(result.ok && result.locations[0]?.locationLabel).toBe("Nagasaki, Japan");
  });

  it("rejects mismatched array lengths", () => {
    const result = parseLocationList({
      latitudes: ["32.9", "35.0"],
      longitudes: ["130.3"],
      locationLabels: ["Nagasaki, Japan", "Tokyo, Japan"],
    });
    expect(result.ok).toBe(false);
  });

  it("rejects when one entry among several is invalid", () => {
    const result = parseLocationList({
      latitudes: ["32.9", "91"],
      longitudes: ["130.3", "139.0"],
      locationLabels: ["Nagasaki, Japan", "Bad"],
    });
    expect(result.ok).toBe(false);
  });

  it("rejects a whitespace-only label", () => {
    const result = parseLocationList({
      latitudes: ["32.9"],
      longitudes: ["130.3"],
      locationLabels: ["   "],
    });
    expect(result.ok).toBe(false);
  });

  it("rejects out-of-range latitude", () => {
    const result = parseLocationList({ latitudes: ["91"], longitudes: ["130.3"], locationLabels: ["X"] });
    expect(result.ok).toBe(false);
  });

  it("rejects out-of-range longitude", () => {
    const result = parseLocationList({ latitudes: ["32.9"], longitudes: ["-181"], locationLabels: ["X"] });
    expect(result.ok).toBe(false);
  });

  it("rejects non-numeric coordinates", () => {
    const result = parseLocationList({ latitudes: ["abc"], longitudes: ["130.3"], locationLabels: ["X"] });
    expect(result.ok).toBe(false);
  });

  it("rejects blank or whitespace-only coordinates", () => {
    for (const blank of ["", "  "]) {
      expect(
        parseLocationList({ latitudes: [blank], longitudes: ["130.3"], locationLabels: ["X"] }).ok,
      ).toBe(false);
      expect(
        parseLocationList({ latitudes: ["32.9"], longitudes: [blank], locationLabels: ["X"] }).ok,
      ).toBe(false);
    }
  });

  it("accepts boundary values", () => {
    const result = parseLocationList({ latitudes: ["-90"], longitudes: ["180"], locationLabels: ["X"] });
    expect(result.ok).toBe(true);
  });
});
