import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { shortLabel, type NominatimLike } from "@/lib/geocode-label";

// Both the search box and the reverse-geocode-on-pin-drop calls in
// LocationPicker.tsx go through here rather than hitting Nominatim
// directly from the browser (008-post-locations/plan.md §2):
// - Nominatim's usage policy requires a descriptive User-Agent/Referer
//   identifying the calling application, which browser fetch() can't set
//   (the browser owns that header).
// - Keeps the third-party dependency swappable behind one file.
// Only the author's editor calls this today, so the whole route is
// author-gated rather than splitting search vs. reverse.
const NOMINATIM_BASE = "https://nominatim.openstreetmap.org";
const USER_AGENT = "japan-site-blog (personal travel blog, non-commercial)";

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (session.role !== "author") {
    return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q");
  const lat = searchParams.get("lat");
  const lng = searchParams.get("lng");

  let upstreamUrl: string;
  if (q !== null) {
    if (q.trim().length === 0) {
      return NextResponse.json({ error: "q must not be empty." }, { status: 400 });
    }
    upstreamUrl = `${NOMINATIM_BASE}/search?format=jsonv2&addressdetails=1&accept-language=en&limit=5&q=${encodeURIComponent(q)}`;
  } else if (lat !== null && lng !== null) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) {
      return NextResponse.json({ error: "lat/lng must be numbers." }, { status: 400 });
    }
    upstreamUrl = `${NOMINATIM_BASE}/reverse?format=jsonv2&addressdetails=1&accept-language=en&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;
  } else {
    return NextResponse.json(
      { error: "Provide either q, or both lat and lng." },
      { status: 400 },
    );
  }

  const upstreamResponse = await fetch(upstreamUrl, {
    headers: { "User-Agent": USER_AGENT },
  });
  if (!upstreamResponse.ok) {
    return NextResponse.json({ error: "Geocoding service error." }, { status: 502 });
  }

  // English, short label added next to Nominatim's own fields — the picker
  // saves this instead of the full postal address.
  const data = await upstreamResponse.json();
  const withLabel = (item: NominatimLike) => ({ ...item, label: shortLabel(item) });
  return NextResponse.json(Array.isArray(data) ? data.map(withLabel) : withLabel(data));
}
