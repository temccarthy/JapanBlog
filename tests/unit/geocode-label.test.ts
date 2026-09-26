import { describe, expect, it } from "vitest";
import { shortLabel } from "@/lib/geocode-label";

describe("shortLabel", () => {
  it("joins the place name and its city", () => {
    expect(
      shortLabel({ name: "Peace Park", address: { city: "Nagasaki", state: "Nagasaki Prefecture" } }),
    ).toBe("Peace Park, Nagasaki");
  });

  it("falls back through town, village and prefecture", () => {
    expect(shortLabel({ name: "Beach", address: { village: "Ojika" } })).toBe("Beach, Ojika");
    expect(shortLabel({ name: "Cape", address: { state: "Nagasaki Prefecture" } })).toBe(
      "Cape, Nagasaki Prefecture",
    );
  });

  it("does not repeat the name when it is the city", () => {
    expect(shortLabel({ name: "Nagasaki", address: { city: "Nagasaki" } })).toBe("Nagasaki");
  });

  it("uses only the city when there is no name", () => {
    expect(shortLabel({ address: { town: "Hirado" } })).toBe("Hirado");
  });

  it("falls back to the first two parts of display_name", () => {
    expect(shortLabel({ display_name: "A, B, C, D" })).toBe("A, B");
  });
});
