"use client";

import {
  useCallback,
  useEffect,
  useState,
  useTransition,
  type ComponentProps,
} from "react";
import { useRouter } from "next/navigation";
import DraftCleanupWatcher from "@/components/DraftCleanupWatcher";
import EditPostClient from "./EditPostClient";
import { mediaPorts } from "./media-ports";
import { getContentRevision } from "@/lib/actions/content";
import { createMediaSession } from "@/lib/media-session";

type Props = Omit<
  ComponentProps<typeof EditPostClient>,
  "loadingLatest" | "onLoadLatest" | "mediaSession"
>;

const NOTICE_MS = 5000;

// Reloads the edit screen's content in place, without a full page load,
// when another device has saved a newer version (015-edit-conflicts/
// plan.md §4). router.refresh() fetches fresh server props; once they've
// arrived and carry the revision being waited for, bumping the key remounts
// EditPostClient so every piece of local state (title, body, locations)
// starts over from them. Only a reload asked for here bumps the key, so the
// revalidation after this tab's own saves never remounts mid-typing.
//
// The media session lives here, above that key, so running uploads, failed
// ones and their Retry buttons survive a reload
// (024-architecture-deepening-2/plan.md §E2).
export default function EditPostSync(props: Props) {
  const router = useRouter();
  const [mountKey, setMountKey] = useState(0);
  const [awaitingRevision, setAwaitingRevision] = useState<number | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [showNotice, setShowNotice] = useState(false);
  const [mediaSession] = useState(() =>
    createMediaSession({ postId: props.postId, items: props.media, ports: mediaPorts }),
  );

  // React's "adjust state during rendering" pattern, same as useEditSession's
  // save result: fires once, on the render that brings the awaited revision.
  // Not before the refresh is in, even if this tab already has that revision:
  // media changes don't always bump it, so the list could be an old one. (A
  // photo added while the refresh runs isn't lost either: Next fetches again
  // after its Server Action, and `refreshing` covers that too.)
  if (awaitingRevision !== null && !refreshing && props.revision >= awaitingRevision) {
    setAwaitingRevision(null);
    setMountKey((k) => k + 1);
    setShowNotice(true);
  }

  useEffect(() => {
    if (!showNotice) return;
    const timer = setTimeout(() => setShowNotice(false), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [showNotice]);

  const { postId } = props;
  const loadLatest = useCallback(
    async (latestRevision: number | null) => {
      let target = latestRevision;
      setPreparing(true);
      try {
        // Photos still uploading would be missing from what's loaded.
        await mediaSession.whenIdle();
        target ??= await getContentRevision(postId);
      } catch {
        target = null;
      } finally {
        setPreparing(false);
      }
      // Couldn't reach the server, or the item is gone: fall back to a
      // full reload, which shows the latest or the not-found page.
      if (target === null) {
        window.location.reload();
        return;
      }
      setAwaitingRevision(target);
      startRefresh(() => router.refresh());
    },
    [postId, router, mediaSession],
  );

  return (
    <>
      {props.title === "" && <DraftCleanupWatcher postId={postId} />}
      {showNotice && (
        <p
          role="status"
          className="mb-4 rounded-lg bg-brand-tint px-3 py-2 text-sm font-semibold text-brand-dark"
        >
          Updated with changes from another device.
        </p>
      )}
      <EditPostClient
        key={mountKey}
        {...props}
        mediaSession={mediaSession}
        loadingLatest={preparing || awaitingRevision !== null}
        onLoadLatest={loadLatest}
      />
    </>
  );
}
