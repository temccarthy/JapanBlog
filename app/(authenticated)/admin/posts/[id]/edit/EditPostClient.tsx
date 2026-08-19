"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import EditPostForm, { type EditPostFormHandle } from "./EditPostForm";
import PhotoManager, { type Photo } from "./PhotoManager";
import { type LocationValue } from "./LocationPicker";
import type { ParsedLocation } from "@/lib/location";

// ssr: false — maplibre-gl (used inside LocationPicker) touches `window`
// at module load, and this is the only way to keep it off the server
// render from a Server Component ancestor (see LocationPicker.tsx's own
// comment on why it's a static, not runtime-dynamic, import internally).
const LocationPicker = dynamic(() => import("./LocationPicker"), { ssr: false });

// Holds the one thing EditPostForm and PhotoManager both need: the current
// photo list. PhotoManager is a fully controlled component here — it owns
// none of this state itself, just the upload/reorder/delete mutations
// against it — so the body editor's markdown preview always reads exactly
// what PhotoManager last wrote, with no separate mirrored copy to drift.
// Location works the same way: LocationPicker owns the map/marker, but
// the actual value lives here so EditPostForm can submit it as hidden
// fields on the same save/publish submission (008-post-locations/plan.md
// §3).
export default function EditPostClient({
  postId,
  kind = "post",
  title,
  body,
  publishedAt,
  skipNotification,
  photos: initialPhotos,
  latitude,
  longitude,
  locationLabel,
  savedLocations,
}: {
  postId: string;
  kind?: "post" | "gallery";
  title: string;
  body: string;
  publishedAt: Date | null;
  skipNotification: boolean;
  photos: Photo[];
  latitude: number | null;
  longitude: number | null;
  locationLabel: string | null;
  savedLocations: ParsedLocation[];
}) {
  const [photos, setPhotos] = useState(initialPhotos);
  const [location, setLocation] = useState<LocationValue | null>(
    latitude !== null && longitude !== null && locationLabel !== null
      ? { latitude, longitude, label: locationLabel }
      : null,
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
        skipNotification={skipNotification}
        photos={photos}
        location={location}
      />

      <div className="mt-8 pt-6 border-t border-line">
        <h2 className="text-lg font-extrabold mb-4">Photos</h2>
        <PhotoManager
          key={postId}
          postId={postId}
          kind={kind}
          photos={photos}
          setPhotos={setPhotos}
          onLinkPhoto={
            // No long-form body to link photos into on a gallery
            // (010-galleries/plan.md §6) — PhotoManager hides the
            // link-icon affordance entirely when this is undefined.
            kind === "gallery"
              ? undefined
              : (photoIndex) => formRef.current?.insertPhotoLink(photoIndex)
          }
        />
      </div>

      {kind === "post" && (
        <div className="mt-8 pt-6 border-t border-line">
          <h2 className="text-lg font-extrabold mb-4">Location</h2>
          <LocationPicker
            value={location}
            onChange={setLocation}
            savedLocations={savedLocations}
          />
        </div>
      )}
    </>
  );
}
