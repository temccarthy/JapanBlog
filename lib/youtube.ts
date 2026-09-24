// Pure YouTube URL/id logic — no DB, importable from Server Actions, the
// editor's client-side paste check, and the email senders alike
// (012-video-support/plan.md §5).

const ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

const WATCH_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

// Accepts youtube.com/watch?v=, youtu.be/<id>, /shorts/<id>, and
// /embed/<id>, tolerating surrounding whitespace and extra query
// parameters, and rejecting everything else (a Google Photos link, a bare
// playlist URL, a watch URL with no v=) — the boundary the server can't
// trust the client on (spec §4, §8).
export function parseYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  const host = url.hostname.toLowerCase();
  let candidate: string | null = null;

  if (host === "youtu.be") {
    candidate = url.pathname.split("/").filter(Boolean)[0] ?? null;
  } else if (WATCH_HOSTS.has(host)) {
    const segments = url.pathname.split("/").filter(Boolean);
    if (url.pathname === "/watch") {
      candidate = url.searchParams.get("v");
    } else if (segments[0] === "shorts" || segments[0] === "embed") {
      candidate = segments[1] ?? null;
    }
  }

  if (!candidate || !ID_PATTERN.test(candidate)) return null;
  return candidate;
}

// The direct i.ytimg.com still URL — used only where a gated, same-origin
// proxy isn't possible (email sends, plan §2's deliberate exception).
export function youtubeStillUrl(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}
