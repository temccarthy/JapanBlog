"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import EditPostForm, { type EditPostFormHandle } from "./EditPostForm";
import MediaManager from "./MediaManager";
import { type LocationValue } from "./LocationPicker";
import type { MediaItem } from "@/lib/media";
import type { ParsedLocation } from "@/lib/location";

// ssr: false — maplibre-gl (used inside LocationPicker) touches `window`
// at module load, and this is the only way to keep it off the server
// render from a Server Component ancestor (see LocationPicker.tsx's own
// comment on why it's a static, not runtime-dynamic, import internally).
const LocationPicker = dynamic(() => import("./LocationPicker"), { ssr: false });

// Holds the one thing EditPostForm and MediaManager both need: the current
// media list. MediaManager is a fully controlled component here — it owns
// none of this state itself, just the upload/reorder/delete mutations
// against it — so the body editor's markdown preview always reads exactly
// what MediaManager last wrote, with no separate mirrored copy to drift.
// Locations work the same way: LocationPicker owns the map/markers, but
// the actual list lives here so EditPostForm can submit it as hidden
// fields on the same save/publish submission (011-multiple-post-locations/
// plan.md §3-4).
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
}) {
  const [media, setMedia] = useState(initialMedia);
  const [locations, setLocations] = useState<LocationValue[]>(() =>
    initialLocations.map((loc) => ({
      latitude: loc.latitude,
      longitude: loc.longitude,
      label: loc.locationLabel,
    })),
  );
  const formRef = useRef<EditPostFormHandle>(null);

  return (
    <>
      <EditPostForm
        ref={formRef}
        postId={postId}
        kind={kind}
        title={title}
        body={body}
        publishedAt={publishedAt}
        scheduledAt={scheduledAt}
        skipNotification={skipNotification}
        media={media}
        locations={locations}
      />

      <div className="mt-8 pt-6 border-t border-line">
        <h2 className="text-lg font-extrabold mb-4">Photos &amp; Videos</h2>
        <MediaManager
          key={postId}
          postId={postId}
          kind={kind}
          media={media}
          setMedia={setMedia}
          linkSync={
            kind === "gallery"
              ? undefined
              : {
                  linkedCaptions: (n) => formRef.current?.linkedCaptions(n) ?? [],
                  remap: (oldIds, newIds) => formRef.current?.remapPhotoLinks(oldIds, newIds),
                }
          }
          onLinkPhoto={
            // No long-form body to link photos into on a gallery
            // (010-galleries/plan.md §6) — MediaManager hides the
            // link-icon affordance entirely when this is undefined.
            kind === "gallery"
              ? undefined
              : (mediaIndex) => formRef.current?.insertPhotoLink(mediaIndex)
          }
        />
      </div>

      {kind === "post" && (
        <div className="mt-8 pt-6 border-t border-line">
          <h2 className="text-lg font-extrabold mb-4">Location</h2>
          <LocationPicker
            value={locations}
            onChange={setLocations}
            savedLocations={savedLocations}
          />
        </div>
      )}
    </>
  );
}
