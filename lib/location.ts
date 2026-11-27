// Pure, DB-free validation for a post's location fields — kept separate
// from lib/actions/content.ts so it's unit-testable without a DATABASE_URL
// (same reasoning as lib/timeline.ts's parseTimelineParams).
//
// A location is all-or-nothing (008-post-locations/spec.md §5, carried
// forward by 011): either latitude, longitude, and locationLabel are all
// present and valid, or the location doesn't exist. A post now has a list
// of these (011-multiple-post-locations/spec.md §5), submitted as three
// same-length, index-aligned arrays — one hidden `<input>` triple per
// location, in display order (plan §4). The author-side picker should
// never produce a mismatched triple or mismatched array lengths, but this
// can't trust that; it's the same defense-in-depth reasoning AGENTS.md
// already applies to auth checks — never trust the client for something
// the server can cheaply re-verify.

// A location as the editor holds it while typing: the picker's shape
// (`label`), as opposed to the server's parsed `locationLabel`.
export interface LocationValue {
  latitude: number;
  longitude: number;
  label: string;
}

export interface ParsedLocation {
  latitude: number;
  longitude: number;
  locationLabel: string;
}

export type LocationListParseResult =
  | { ok: true; locations: ParsedLocation[] }
  | { ok: false; error: string };

const INVALID_LOCATION_ERROR = "Invalid location.";

export function parseLocationList(raw: {
  latitudes: FormDataEntryValue[];
  longitudes: FormDataEntryValue[];
  locationLabels: FormDataEntryValue[];
}): LocationListParseResult {
  const { latitudes, longitudes, locationLabels } = raw;

  if (
    latitudes.length !== longitudes.length ||
    latitudes.length !== locationLabels.length
  ) {
    return { ok: false, error: INVALID_LOCATION_ERROR };
  }

  const locations: ParsedLocation[] = [];
  for (let i = 0; i < latitudes.length; i++) {
    const rawLat = latitudes[i];
    const rawLng = longitudes[i];
    const rawLabel = locationLabels[i];

    if (typeof rawLat !== "string" || typeof rawLng !== "string" || typeof rawLabel !== "string") {
      return { ok: false, error: INVALID_LOCATION_ERROR };
    }

    // Number("") and Number("  ") are 0, so a blank coordinate would
    // otherwise be accepted as a real point at 0.
    if (rawLat.trim() === "" || rawLng.trim() === "") {
      return { ok: false, error: INVALID_LOCATION_ERROR };
    }

    const latitude = Number(rawLat);
    const longitude = Number(rawLng);
    const locationLabel = rawLabel.trim();

    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      return { ok: false, error: INVALID_LOCATION_ERROR };
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return { ok: false, error: INVALID_LOCATION_ERROR };
    }
    if (locationLabel.length === 0) {
      return { ok: false, error: INVALID_LOCATION_ERROR };
    }

    locations.push({ latitude, longitude, locationLabel });
  }

  return { ok: true, locations };
}
