// Pure, DB-free validation for a post's location fields — kept separate
// from lib/actions/posts.ts so it's unit-testable without a DATABASE_URL
// (same reasoning as lib/timeline.ts's parseTimelineParams).
//
// A location is all-or-nothing (008-post-locations/spec.md §5): either
// latitude, longitude, and locationLabel are all present and valid, or
// none of them are set — anything in between (e.g. coordinates with a
// blank label) is rejected. The author-side picker should never produce
// a mismatched triple, but this can't trust that; it's the same
// defense-in-depth reasoning AGENTS.md already applies to auth checks —
// never trust the client for something the server can cheaply re-verify.

export interface ParsedLocation {
  latitude: number;
  longitude: number;
  locationLabel: string;
}

export type LocationParseResult =
  | { ok: true; location: ParsedLocation | null }
  | { ok: false; error: string };

const INVALID_LOCATION_ERROR = "Invalid location.";

export function parseLocationFields(raw: {
  latitude?: FormDataEntryValue | null;
  longitude?: FormDataEntryValue | null;
  locationLabel?: FormDataEntryValue | null;
}): LocationParseResult {
  const { latitude: rawLat, longitude: rawLng, locationLabel: rawLabel } = raw;

  const noneSet = rawLat == null && rawLng == null && rawLabel == null;
  if (noneSet) {
    return { ok: true, location: null };
  }

  if (typeof rawLat !== "string" || typeof rawLng !== "string" || typeof rawLabel !== "string") {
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

  return { ok: true, location: { latitude, longitude, locationLabel } };
}
