import { describe, expect, it } from "vitest";
import { shortLocationLabel } from "@/lib/format-location";

describe("shortLocationLabel", () => {
  it("keeps the city and prefecture of an address-style label", () => {
    expect(
      shortLocationLabel("長崎市平和公園, 岡町, 長崎市, 長崎県, 850-8685, 日本"),
    ).toBe("長崎市, 長崎県");
  });

  it("drops the venue from a three-part label", () => {
    expect(shortLocationLabel("Unzen Hells, Unzen, Nagasaki")).toBe("Unzen, Nagasaki");
    expect(shortLocationLabel("APA Hotel, Yokohama, Kanagawa")).toBe("Yokohama, Kanagawa");
  });

  it("leaves a two-part label alone", () => {
    expect(shortLocationLabel("Hirado, Nagasaki")).toBe("Hirado, Nagasaki");
    expect(shortLocationLabel("Haneda Airport, Tokyo")).toBe("Haneda Airport, Tokyo");
  });

  it("drops postcodes and the country wherever they sit", () => {
    expect(shortLocationLabel("Nagasaki, 850-8685, Japan")).toBe("Nagasaki");
    expect(shortLocationLabel("8508685, Japan, Nagasaki")).toBe("Nagasaki");
  });

  it("handles a single part, whitespace and empty input", () => {
    expect(shortLocationLabel("Nagasaki")).toBe("Nagasaki");
    expect(shortLocationLabel("  Hirado ,  Nagasaki  ")).toBe("Hirado, Nagasaki");
    expect(shortLocationLabel("")).toBe("");
    expect(shortLocationLabel(" , ,")).toBe("");
  });
});
