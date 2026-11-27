"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import EditPostForm, { type EditPostFormHandle } from "./EditPostForm";
import MediaManager from "./MediaManager";
import { type LocationValue } from "./LocationPicker";
import type { MediaItem } from "@/lib/media";
import type { ParsedLocation } from "@/lib/location";
import { getContentRevision } from "@/lib/actions/content";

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
  const [locations, setLocations] = useState<LocationValue[]>(() =>
    initialLocations.map((loc) => ({
      latitude: loc.latitude,
      longitude: loc.longitude,
      label: loc.locationLabel,
    })),
  );
  const formRef = useRef<EditPostFormHandle>(null);
  const [stale, setStale] = useState(false);

  // Locations aren't part of the form's own dirty check, so compare them
  // against what this mount loaded. Conservative: a location change that
  // was since saved still counts, which only means a banner instead of a
  // silent reload.
  const [loadedLocationsKey] = useState(() => JSON.stringify(locations));
  const locationsKeyRef = useRef(loadedLocationsKey);
  useEffect(() => {
    locationsKeyRef.current = JSON.stringify(locations);
  });

  // When the tab comes back into view, check whether another device saved
  // a newer version (015-edit-conflicts/plan.md §3). Clean → reload in
  // place. Unsaved changes → the conflict banner, never a silent replace.
  useEffect(() => {
    let checking = false;

    async function check() {
      if (document.visibilityState !== "visible" || checking) return;
      const before = formRef.current?.syncState();
      if (!before || before.pending) return;

      checking = true;
      let latest: number | null;
      try {
        latest = await getContentRevision(postId);
      } catch {
        // Offline or the session lapsed; the save-time gate still holds.
        return;
      } finally {
        checking = false;
      }
      if (latest === null) return;

      // Re-read after the await: a save of this tab's own that started or
      // finished meanwhile would otherwise look like another device's.
      const now = formRef.current?.syncState();
      if (!now || now.pending || latest <= now.revision) return;

      const locationsChanged = locationsKeyRef.current !== loadedLocationsKey;
      if (now.dirty || locationsChanged) {
        setStale(true);
      } else {
        onLoadLatest(latest);
      }
    }

    function onPageShow(e: PageTransitionEvent) {
      if (e.persisted) check();
    }

    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [postId, loadedLocationsKey, onLoadLatest]);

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
        revision={revision}
        stale={stale}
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
            linkedCaptions:
              kind === "gallery" ? undefined : (n) => formRef.current?.linkedCaptions(n) ?? [],
            remapLocal: (oldIds, newIds) => formRef.current?.remapLocal(oldIds, newIds),
            commitMediaChange: async (assumedOld, run) => {
              // The form is always mounted alongside this; if not, just run.
              if (formRef.current) await formRef.current.commitMediaChange(assumedOld, run);
              else await run();
            },
          }}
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
