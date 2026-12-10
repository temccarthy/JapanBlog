"use client";

import { useEffect, useRef, useState } from "react";
import VideoStill from "@/components/VideoStill";
import { VolumeOffIcon, VolumeOnIcon } from "@/components/icons";
import { loadYouTubeApi, type YouTubePlayer } from "@/lib/youtube-api";
import { setSoundOnThisVisit, soundOnThisVisit } from "@/lib/video-sound";
import { cn } from "@/lib/cn";

// codes 2 (invalid id), 5 (HTML5 error), 100 (removed/private), 101/150
// (embedding disabled) — the only way a bare iframe embed's silence about
// failure becomes an actual signal (plan §5).
const ERROR_CODES = new Set([2, 5, 100, 101, 150]);

export default function VideoSlide({
  youtubeId,
  seed,
  active,
  allowSound,
  interactive,
}: {
  youtubeId: string;
  seed: string;
  // Only true for the one slide currently on screen — the player mounts
  // only then, and is destroyed the moment this goes false, which is also
  // the whole mechanism behind "never more than one video playing at a
  // time" (plan §5): there's never more than one player instance to begin
  // with.
  active: boolean;
  // False for every inline carousel, true only in the fullscreen lightbox
  // (plan §5) — inline playback never unmutes regardless of this visit's
  // remembered preference.
  allowSound: boolean;
  // False for the inline carousel, true in the fullscreen lightbox. In the
  // lightbox a video never autoplays: it opens on its still, with a play
  // button and our sound toggle, and only a tap starts it. Inline, a
  // video in the main post area autoplays muted like any other slide, but
  // isn't a mini video player of its own: no YouTube controls, no tap to
  // pause/resume/seek. Tapping it is the carousel's job (opens the
  // lightbox), not this component's, so `false` here disables the still's
  // own tap-to-play affordance and hides YouTube's chrome, and lets clicks
  // pass through to whatever wraps this component instead of landing on
  // the iframe.
  interactive: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YouTubePlayer | null>(null);
  // Once true, the still stops covering the player for the rest of this
  // mount — including on a later pause. Only the run-up to a video's FIRST
  // play (still mounting, autoplay blocked, reduced motion) shows our
  // still; after that, a pause leaves YouTube's own paused frame and
  // controls visible, same as any other video player, rather than
  // reverting to a thumbnail on every pause.
  const [hasStartedPlaying, setHasStartedPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  // Set by a tap on the still — the user gesture that starts playback when
  // reduced motion suppressed the automatic mount, or that resumes it when
  // the browser refused autoplay despite the player already existing.
  // Interactive (lightbox) only — the inline carousel has no such tap.
  const [manualPlay, setManualPlay] = useState(false);
  // True from the moment a manual tap requests playback until it actually
  // starts — gives the reader feedback that their tap registered instead
  // of the still just sitting there unchanged for however long the player
  // takes to load and start.
  const [loading, setLoading] = useState(false);
  // The sound toggle on the lightbox's still (ours, not YouTube's: spec §5
  // asks for a clearly visible, touch-sized control). Seeded from this
  // visit's preference on every mount, so coming back to a video shows
  // whatever the reader last chose; read again at play time.
  const [soundOn, setSoundOn] = useState(() => allowSound && soundOnThisVisit());

  function toggleSound() {
    const next = !soundOn;
    setSoundOn(next);
    setSoundOnThisVisit(next);
  }

  useEffect(() => {
    if (!active) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Only the inline carousel mounts a player on its own (muted
    // autoplay), and not under reduced motion (spec §5). In the lightbox
    // the still, with its play button and sound toggle, is the whole
    // experience until manualPlay flips true from a tap. The inline
    // carousel has no tap-to-play of its own, so a reduced-motion reader
    // there just sees the still until they open the lightbox. An early
    // return registers no cleanup, so it can't reset manualPlay.
    const autoMount = !interactive && !reducedMotion;
    if (!autoMount && !manualPlay) return;

    let cancelled = false;
    let player: YouTubePlayer | null = null;

    loadYouTubeApi().then((YT) => {
      if (cancelled || !containerRef.current) return;
      player = new YT.Player(containerRef.current, {
        videoId: youtubeId,
        // The privacy-enhanced embed spec §5 requires.
        host: "https://www.youtube-nocookie.com",
        playerVars: {
          playsinline: 1,
          rel: 0,
          modestbranding: 1,
          // Readers need to pause, scrub, and go fullscreen (spec §5) —
          // YouTube's own controls are the ones that do all three
          // correctly. Not shown at all inline: there's nothing to click
          // (pointer-events is off on the whole slide there), so a visible
          // but dead control bar would just be confusing chrome.
          controls: interactive ? 1 : 0,
        },
        events: {
          onReady: (event) => {
            // Muted autoplay is the only kind browsers reliably allow.
            event.target.mute();
            event.target.playVideo();
            if (allowSound && soundOnThisVisit()) {
              // Unmuting an already-playing muted player is permitted;
              // starting unmuted from the first frame is not.
              event.target.unMute();
            }
          },
          onStateChange: (event) => {
            if (event.data === YT.PlayerState.PLAYING) {
              setHasStartedPlaying(true);
              setLoading(false);
              // Focusing the iframe the moment autoplay actually starts
              // means the lightbox's left/right-to-seek works right away,
              // with no click into the player first required. Only in the
              // lightbox — the inline carousel isn't a keyboard-driven
              // player (its iframe has controls off and pointer-events
              // off), so stealing focus there would just be surprising.
              if (interactive) {
                event.target.getIframe()?.focus();
              }
            }
            // Deliberately no blur() on pause/ended here. That was tried,
            // to reclaim page-level keyboard focus so Escape could close
            // the lightbox even after a reader clicked into the player —
            // but PAUSED also fires from an ordinary spacebar pause or
            // mid-seek, so it yanked focus out of the iframe on every one
            // of those too, breaking the player's own keyboard controls
            // (space to resume, left/right to seek again) until the
            // reader clicked back into it. The always-visible Close
            // button is the fallback once focus is inside the iframe.
          },
          onError: (event) => {
            if (ERROR_CODES.has(event.data)) {
              setUnavailable(true);
              setLoading(false);
            }
          },
        },
      });
      playerRef.current = player;
    });

    return () => {
      cancelled = true;
      // A mute/unmute done in YouTube's own controls becomes this visit's
      // preference, so the next video's toggle starts where the reader
      // left off. Guarded like handleStillTap: the real methods only
      // exist once the player has initialised.
      if (allowSound && typeof player?.isMuted === "function") {
        setSoundOnThisVisit(!player.isMuted());
      }
      player?.destroy();
      playerRef.current = null;
      // Runs on deactivation (and on any dep change while active) — the
      // player is gone, so the still needs to be what's showing again,
      // and a later reactivation should re-respect reduced motion instead
      // of remembering a stale manual-play choice from this visit.
      setHasStartedPlaying(false);
      setUnavailable(false);
      setManualPlay(false);
      setLoading(false);
      setSoundOn(allowSound && soundOnThisVisit());
    };
  }, [active, youtubeId, allowSound, interactive, manualPlay]);

  function handleStillTap() {
    if (!interactive || unavailable) return;
    setLoading(true);
    if (!playerRef.current) {
      // Reduced motion never auto-mounted one — this tap is the gesture
      // that does.
      setManualPlay(true);
      return;
    }
    // Player already exists (mounted, autoplay just didn't take) — a real
    // click is the user gesture browsers require to start it now. But
    // `new YT.Player()` returns a placeholder object synchronously; its
    // real playback methods only get grafted on once the player finishes
    // initializing internally (around when onReady fires), so a tap that
    // lands in that gap can't call .playVideo() yet — guard for it rather
    // than assume playerRef.current being set means it's fully ready.
    // onReady's own autoplay attempt (mute + playVideo) already covers
    // this case once it does fire, so there's nothing else to do here.
    if (typeof playerRef.current.playVideo === "function") {
      playerRef.current.playVideo();
    }
  }

  const still = (
    <VideoStill youtubeId={youtubeId} seed={seed} sizes="100vw" loading={loading} />
  );

  return (
    <div
      className={cn(
        "relative size-full flex items-center justify-center bg-black",
        !interactive && "pointer-events-none",
      )}
    >
      <div className="relative w-full aspect-video">
        {/* Always mounted underneath — swapping which element is visible
            (still vs. player) never changes this box's geometry, so there
            is no layout shift and never a blank/frozen frame (spec §5,
            §6). The outer/inner div split matters: YT.Player replaces its
            target element in place (a raw DOM swap, invisible to React).
            If containerRef pointed straight at the element React itself
            manages, React's own unmount (swiping away from this slide)
            would try to remove a node YT already detached and throw
            NotFoundError. Targeting a nested div instead means React only
            ever unmounts the untouched outer wrapper. */}
        <div className="absolute inset-0 [&>iframe]:absolute [&>iframe]:inset-0 [&>iframe]:size-full">
          {/* YT.Player's iframe gets a hardcoded 640x360 by default (its
              own `width`/`height` HTML attributes) unless told otherwise —
              without the sizing above, mounting the player visibly resized
              the slide away from the responsive box the still was filling.
              `playerVars` doesn't cover this; it's the iframe's own
              attributes, which a plain CSS rule outranks regardless. */}
          <div ref={containerRef} />
        </div>

        {!hasStartedPlaying &&
          !unavailable &&
          (interactive ? (
            <button
              type="button"
              onClick={handleStillTap}
              aria-label="Play video"
              className="absolute inset-0"
            >
              {still}
            </button>
          ) : (
            <div className="absolute inset-0">{still}</div>
          ))}

        {/* Only on the lightbox's still, until the play tap: once YouTube
            is playing, its own controls handle sound. Inside this slide
            rather than the lightbox so it moves with a swipe and comes
            back with the still whenever the reader returns. */}
        {interactive && allowSound && active && !manualPlay && !hasStartedPlaying && !unavailable && (
          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={soundOn}
            aria-label={soundOn ? "Sound on: tap to mute" : "Sound off: tap to turn on"}
            className="absolute right-2 md:right-4 top-2 z-10 size-11 rounded-full bg-black/50 hover:bg-black/70 transition-colors text-white flex items-center justify-center"
          >
            {soundOn ? <VolumeOnIcon className="size-5" /> : <VolumeOffIcon className="size-5" />}
          </button>
        )}

        {unavailable && (
          <div className="absolute inset-0 flex items-center justify-center bg-shell text-center px-6">
            <p className="text-subtle font-semibold text-sm">
              This video is no longer available.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
