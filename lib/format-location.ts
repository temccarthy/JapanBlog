// Short place names for list cards and the lead post (specs/018 plan §7).
// A saved label can be a full postal address ("長崎市平和公園, 岡町, 長崎市,
// 長崎県, 850-8685, 日本") or "Place, City, Prefecture"; a card shows the
// last two parts that aren't a postcode or the country, which is the city
// and prefecture for any label of three or more parts. Ending at the same
// level every time keeps cards consistent (taking the first two parts cut
// some labels at the city and others at the prefecture). The post page and
// map keep the full label. Pure, so it's unit tested without the DB.
const COUNTRY_NAMES = new Set(["japan", "日本", "日本国"]);
const POSTCODE = /^\d{3,}(?:-\d+)?$/;

export function shortLocationLabel(label: string): string {
  const parts = label
    .split(",")
    .map((part) => part.trim())
    .filter(
      (part) =>
        part.length > 0 &&
        !POSTCODE.test(part) &&
        !COUNTRY_NAMES.has(part.toLowerCase()),
    );
  return parts.slice(-2).join(", ");
}
