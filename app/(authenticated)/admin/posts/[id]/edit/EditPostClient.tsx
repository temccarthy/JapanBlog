"use client";

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import DeletePostButton from "@/components/DeletePostButton";
import EditPostForm, { type EditPostFormHandle } from "./EditPostForm";
import MediaManager from "./MediaManager";
import { useEditSession } from "./useEditSession";
import type { MediaItem } from "@/lib/media";
import type { MediaSession } from "@/lib/media-session";
import type { ParsedLocation } from "@/lib/location";

// ssr: false — maplibre-gl (used inside LocationPicker) touches `window`
// at module load, and this is the only way to keep it off the server
// render from a Server Component ancestor (see LocationPicker.tsx's own
// comment on why it's a static, not runtime-dynamic, import internally).
//
// Losing the connection before it has loaded must not take the editor with
// it (026-offline-editing). The places themselves still save with the form.
const LocationPicker = dynamic(() => import("./LocationPicker").catch(() => PickerUnavailable), {
  ssr: false,
});

function PickerUnavailable() {
  return (
    <p className="text-sm text-subtle">
      The map couldn&apos;t load. To change places, reload this page once you&apos;re online and
      your writing is saved.
    </p>
  );
}

// Wires the edit session (useEditSession: every typed field, the saved
// baseline, conflicts, autosave, the freshness check) to the three things
// that render it, and connects it to the media session (the photos and
// uploads, which outlive this component: see EditPostSync). MediaManager and
// the body editor's markdown preview read the same media list from there.
// Locations work the same way: LocationPicker owns the map/markers, but the
// actual list lives in the edit session so EditPostForm can submit it as
// hidden fields on the same save/publish submission
// (011-multiple-post-locations/plan.md §3-4).
export default function EditPostClient({
  postId,
  kind = "post",
  title,
  body,
  publishedAt,
  scheduledAt,
  skipNotification,
  media: loadedMedia,
  mediaSession,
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
  // As the server had it when this mounted.
  media: MediaItem[];
  mediaSession: MediaSession;
  locations: ParsedLocation[];
  savedLocations: ParsedLocation[];
  revision: number;
  loadingLatest: boolean;
  // Asks EditPostSync to reload this item's latest version in place, once
  // the server has reached `latestRevision`.
  onLoadLatest: (latestRevision: number | null) => void;
}) {
  // On mount only: a mount is the first load or a reload, and either way the
  // server's list is the one to start from. The prop also changes after this
  // tab's own saves, when the session is ahead of it. A layout effect, so the
  // old list never paints.
  useLayoutEffect(() => {
    mediaSession.replaceItems(loadedMedia);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const media = useSyncExternalStore(
    mediaSession.subscribe,
    mediaSession.getSnapshot,
    mediaSession.getSnapshot,
  );
  const session = useEditSession({
    postId,
    title,
    body,
    locations: initialLocations,
    revision,
    publishedAt,
    scheduledAt,
    uploading: media.uploading,
    onLoadLatest,
  });
  useEffect(() => mediaSession.connect(session.mediaSync));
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
        media={media.items}
        loadingLatest={loadingLatest}
        // Loading the latest falls back to reloading the page, which offline
        // would lose the editor.
        onLoadLatest={async () => {
          if (await session.checkConnection()) onLoadLatest(null);
        }}
      />

      <div className="mt-8 pt-6 border-t border-line">
        <h2 className="text-lg font-extrabold mb-4">Photos &amp; Videos</h2>
        <MediaManager
          postId={postId}
          session={mediaSession}
          snapshot={media}
          offline={session.offline}
          // A gallery shows no link warning.
          linkedCaptions={kind === "gallery" ? undefined : session.linkedCaptions}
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
            list={session.state.current.locations}
            onEvent={session.sendLocation}
            savedLocations={savedLocations}
            offline={session.offline}
          />
        </div>
      )}

      <div className="mt-8 pt-6 border-t border-line">
        <DeletePostButton postId={postId} kind={kind} disabled={session.offline} />
      </div>
    </>
  );
}
