// Turns a Nominatim result into the short label the site shows ("Peace
// Park, Nagasaki") instead of its full postal-address `display_name`
// (which for a Japanese place is a long string of districts, prefecture and
// postcode). Pure so it can be unit tested without the network.
export interface NominatimLike {
  name?: string;
  display_name?: string;
  address?: Record<string, string | undefined>;
}

const PLACE_KEYS = ["city", "town", "village", "municipality", "county", "state"] as const;

export function shortLabel(result: NominatimLike): string {
  const name = result.name?.trim() ?? "";
  const address = result.address ?? {};
  const place = PLACE_KEYS.map((key) => address[key]?.trim()).find(Boolean) ?? "";

  if (name && place && name !== place) return `${name}, ${place}`;
  if (name || place) return name || place;

  // No structured name/place at all: the first two parts of the full
  // address are the most specific ones.
  return (result.display_name ?? "").split(",").slice(0, 2).join(",").trim();
}
