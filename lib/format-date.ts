// One formatter for every date the site shows. Pinned to Japan time and a
// fixed locale so a post reads the same on a UTC Vercel server, on the
// author's laptop, and in a reader's browser (no hydration mismatch either).
// "Sep 24, 2026", date only: for a travel diary the day is what matters, and
// a bare clock time would leave readers guessing whose time zone it is.
const formatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeZone: "Asia/Tokyo",
});

export function formatDate(date: Date): string {
  return formatter.format(date);
}

const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Tokyo",
});

// Full timestamp, labeled with the zone so it's unambiguous (tooltip text).
export function formatDateTimeJapan(date: Date): string {
  return `${dateTimeFormatter.format(date)} JST`;
}

// "just now", "5m ago", "3h ago", "Yesterday", then a plain date. Depends on
// the current time, so callers rendering it on the server and client must
// tolerate a mismatch (suppressHydrationWarning).
export function formatRelative(date: Date, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  if (hours < 48) return "Yesterday";
  return formatDate(date);
}

// A scheduled time, in the viewer's own zone (the one place this site doesn't
// pin to Japan time: the author picks a time on their own clock, and the
// server can't know which zone that is). Client-only for that reason; see
// components/ScheduledLabel.tsx.
const scheduledFormatter = new Intl.DateTimeFormat("en-US", {
  // Spelled out because dateStyle/timeStyle can't be combined with
  // timeZoneName.
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

export function formatScheduledTime(date: Date): string {
  return scheduledFormatter.format(date);
}
