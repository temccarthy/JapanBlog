// Lazy, module-level-singleton loader for YouTube's IFrame Player API.
// Nothing imports this at module scope — VideoSlide calls loadYouTubeApi()
// only when it's about to mount a player, which is what keeps the script
// itself off the page for a reader who never swipes to a video
// (012-video-support/plan.md §5, spec §5's "don't load the player until
// wanted").

// Minimal surface this app actually uses — not the full YT.Player API.
export interface YouTubePlayer {
  destroy(): void;
  mute(): void;
  unMute(): void;
  // Read on leaving a video, so a mute/unmute done in YouTube's own
  // controls carries over as this visit's sound preference.
  isMuted(): boolean;
  playVideo(): void;
  // Lets VideoSlide reclaim page-level keyboard focus (blur the iframe)
  // once a reader pauses — a cross-origin iframe's own keydown events are
  // invisible to any parent-page listener while it holds focus, which is
  // what otherwise breaks the lightbox's Escape-to-close while a video was
  // ever clicked into.
  getIframe(): HTMLIFrameElement;
}

export interface YouTubePlayerOptions {
  host?: string;
  playerVars?: Record<string, number>;
  events?: {
    onReady?: (event: { target: YouTubePlayer }) => void;
    onStateChange?: (event: { data: number; target: YouTubePlayer }) => void;
    onError?: (event: { data: number }) => void;
  };
}

interface YT {
  Player: new (
    element: HTMLElement,
    options: YouTubePlayerOptions & { videoId: string },
  ) => YouTubePlayer;
  PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
}

declare global {
  interface Window {
    YT?: YT;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YT> | null = null;

export function loadYouTubeApi(): Promise<YT> {
  if (apiPromise) return apiPromise;

  apiPromise = new Promise((resolve) => {
    if (window.YT?.Player) {
      resolve(window.YT);
      return;
    }

    // The IFrame API owns this exact global callback name — it calls it
    // once the injected script has finished loading, regardless of how
    // many Players end up on the page. A single module-level promise is
    // what lets more than one VideoSlide mount without racing to
    // overwrite each other's callback.
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve(window.YT!);
    };

    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
  });

  return apiPromise;
}
