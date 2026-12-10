// The full-screen viewer's sound preference for this visit
// (012-video-support/plan.md §5): set by the sound toggle on a video's
// preview, and by the reader's own mute/unmute in YouTube's controls when
// they leave a video. sessionStorage rather than a module variable so "the
// rest of this visit" survives a reload in the same tab. try/catch'd,
// defaulting to muted, since sessionStorage can throw or be unavailable (a
// private window, blocked site data).
const KEY = "video-sound-unmuted";

export function soundOnThisVisit(): boolean {
  try {
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setSoundOnThisVisit(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(KEY, "1");
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage unavailable — the toggle still works for this video; the
    // next one just starts muted again.
  }
}
