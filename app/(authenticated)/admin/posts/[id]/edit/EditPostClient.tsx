"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import EditPostForm, { type EditPostFormHandle } from "./EditPostForm";
import MediaManager from "./MediaManager";
import { useEditSession } from "./useEditSession";
import type { MediaItem } from "@/lib/media";
import type { ParsedLocation } from "@/lib/location";

// ssr: false — maplibre-gl (used inside LocationPicker) touches `window`
// at module load, and this is the only way to keep it off the server
// render from a Server Component ancestor (see LocationPicker.tsx's own
// comment on why it's a static, not runtime-dynamic, import internally).
const LocationPicker = dynamic(() => import("./LocationPicker"), { ssr: false });

// Wires the edit session (useEditSession: every typed field, the saved
// baseline, conflicts, autosave, the freshness check) to the three things
// that render it. It also holds the one other thing EditPostForm and
// MediaManager both need: the current media list. MediaManager is a fully
// controlled component here — it owns none of this state itself, just the
// upload/reorder/delete mutations against it — so the body editor's
// markdown preview always reads exactly what MediaManager last wrote, with
// no separate mirrored copy to drift. Locations work the same way:
// LocationPicker owns the map/markers, but the actual list lives in the
// session so EditPostForm can submit it as hidden fields on the same
// save/publish submission (011-multiple-post-locations/plan.md §3-4).
export default function EditPostClient({
  postId,
  kind = "post",
  title,
  body,
  publishedAt,
  scheduledAt,
  skipNotification,
  media: initialMedia,
  locations: initialLocations,
  savedLocations,
  revision,
  loadingLatest,
  onLoadLatest,
}: {
  postId: string;
  kind?: "post" | "gallery";
  title: string;
  body: string;
  publishedAt: Date | null;
  scheduledAt: Date | null;
  skipNotification: boolean;
  media: MediaItem[];
  locations: ParsedLocation[];
  savedLocations: ParsedLocation[];
  revision: number;
  loadingLatest: boolean;
  // Asks EditPostSync to reload this item's latest version in place, once
  // the server has reached `latestRevision`.
  onLoadLatest: (latestRevision: number | null) => void;
}) {
  const [media, setMedia] = useState(initialMedia);
  const session = useEditSession({
    postId,
    title,
    body,
    locations: initialLocations,
    revision,
    onLoadLatest,
  });
  const formHandleRef = useRef<EditPostFormHandle>(null);

  return (
    <>
      <EditPostForm
        ref={formHandleRef}
        session={session}
        postId={postId}
        kind={kind}
        title={title}
        publishedAt={publishedAt}
        scheduledAt={scheduledAt}
        skipNotification={skipNotification}
        media={media}
        loadingLatest={loadingLatest}
        onLoadLatest={() => onLoadLatest(null)}
      />

      <div className="mt-8 pt-6 border-t border-line">
        <h2 className="text-lg font-extrabold mb-4">Photos &amp; Videos</h2>
        <MediaManager
          key={postId}
          postId={postId}
          media={media}
          setMedia={setMedia}
          mediaSync={{
            ...session.mediaSync,
            // A gallery shows no link warning.
            linkedCaptions: kind === "gallery" ? undefined : session.mediaSync.linkedCaptions,
          }}
          onLinkPhoto={
            // No long-form body to link photos into on a gallery
            // (010-galleries/plan.md §6) — MediaManager hides the
            // link-icon affordance entirely when this is undefined.
            kind === "gallery"
              ? undefined
              : (mediaIndex) => formHandleRef.current?.insertPhotoLink(mediaIndex)
          }
        />
      </div>

      {kind === "post" && (
        <div className="mt-8 pt-6 border-t border-line">
          <h2 className="text-lg font-extrabold mb-4">Location</h2>
          <LocationPicker
            value={session.state.current.locations}
            onChange={session.setLocations}
            savedLocations={savedLocations}
          />
        </div>
      )}
    </>
  );
}
