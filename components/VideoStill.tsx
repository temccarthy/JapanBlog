"use client";

import { useState } from "react";
import Image from "next/image";
import { placeholderGradientFor } from "@/lib/placeholderGradient";
import { PlayIcon } from "@/components/icons";
import CropOrWashImage from "@/components/CropOrWashImage";

// The one place a video's still is rendered — the proxied thumbnail (never
// i.ytimg.com directly, see app/api/video-still) plus a play badge, falling
// back to a placeholder gradient if the still can't be fetched at all
// (012-video-support/plan.md §2). Used both as a post's representative
// image (timeline, admin list, editor grid) and inside VideoSlide, where it
// stays mounted underneath the player at every moment playback isn't
// actively running.
export default function VideoStill({
  youtubeId,
  seed,
  sizes,
  priority,
  loading,
  fit = "cover",
}: {
  youtubeId: string;
  seed: string;
  sizes: string;
  priority?: boolean;
  // True from a manual tap-to-play (VideoSlide) until playback actually
  // starts — swaps the static play badge for a spinner so the tap reads as
  // registered instead of the still just sitting there unchanged while the
  // player loads. Omitted everywhere else this component is used (the
  // timeline, admin list, editor grid), which only ever show the static
  // badge.
  loading?: boolean;
  // "crop-or-wash" for the post's media viewer, like PostImage.
  fit?: "cover" | "crop-or-wash";
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className={`absolute inset-0 bg-gradient-to-br ${placeholderGradientFor(seed)}`} />
    );
  }

  return (
    <div className="absolute inset-0">
      {fit === "crop-or-wash" ? (
        <CropOrWashImage
          src={`/api/video-still/${youtubeId}`}
          sizes={sizes}
          priority={priority}
          onError={() => setFailed(true)}
        />
      ) : (
        <Image
          src={`/api/video-still/${youtubeId}`}
          alt=""
          fill
          sizes={sizes}
          className="object-cover"
          unoptimized
          priority={priority}
          onError={() => setFailed(true)}
        />
      )}
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="flex items-center justify-center size-12 rounded-full bg-black/50 text-white">
          {loading ? (
            <span
              role="status"
              aria-label="Loading"
              className="size-5 rounded-full border-2 border-white/30 border-t-white animate-spin"
            />
          ) : (
            <PlayIcon className="size-5 ml-0.5" />
          )}
        </span>
      </div>
    </div>
  );
}
