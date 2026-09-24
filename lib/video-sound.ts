// Two-function sessionStorage wrapper backing the fullscreen unmute control
// (012-video-support/plan.md §5) — sessionStorage rather than a module
// variable so "the rest of this visit" survives a reload in the same tab.
// try/catch'd, defaulting to muted, since sessionStorage can throw or be
// unavailable (a private window, blocked site data).
const KEY = "video-sound-unmuted";

export function hasUnmutedThisVisit(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function rememberUnmuted(): void {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {
    // Storage unavailable — inline playback is unaffected (it never
    // unmutes regardless), and this fullscreen video simply won't be
    // remembered as unmuted for the next one this visit.
  }
}
