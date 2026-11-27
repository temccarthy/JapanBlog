"use client";

import { useCallback, useEffect, useState, type ComponentProps } from "react";
import { useRouter } from "next/navigation";
import EditPostClient from "./EditPostClient";
import { getContentRevision } from "@/lib/actions/content";

type Props = Omit<ComponentProps<typeof EditPostClient>, "loadingLatest" | "onLoadLatest">;

const NOTICE_MS = 5000;

// Reloads the edit screen's content in place, without a full page load,
// when another device has saved a newer version (015-edit-conflicts/
// plan.md §4). router.refresh() fetches fresh server props; once they carry
// the revision being waited for, bumping the key remounts EditPostClient so
// every piece of local state (title, body, media, locations) starts over
// from them. Only a reload asked for here bumps the key, so the
// revalidation after this tab's own saves never remounts mid-typing.
export default function EditPostSync(props: Props) {
  const router = useRouter();
  const [mountKey, setMountKey] = useState(0);
  const [awaitingRevision, setAwaitingRevision] = useState<number | null>(null);
  const [fetching, setFetching] = useState(false);
  const [showNotice, setShowNotice] = useState(false);

  // React's "adjust state during rendering" pattern, same as EditPostForm's
  // baseline: fires once, on the render that brings the awaited revision.
  if (awaitingRevision !== null && props.revision >= awaitingRevision) {
    setAwaitingRevision(null);
    setMountKey((k) => k + 1);
    setShowNotice(true);
  }

  useEffect(() => {
    if (!showNotice) return;
    const timer = setTimeout(() => setShowNotice(false), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [showNotice]);

  const { postId, revision } = props;
  const loadLatest = useCallback(
    async (latestRevision: number | null) => {
      let target = latestRevision;
      if (target === null) {
        setFetching(true);
        try {
          target = await getContentRevision(postId);
        } catch {
          target = null;
        } finally {
          setFetching(false);
        }
        // Couldn't reach the server, or the item is gone: fall back to a
        // full reload, which shows the latest or the not-found page.
        if (target === null) {
          window.location.reload();
          return;
        }
      }
      if (revision >= target) {
        setMountKey((k) => k + 1);
        setShowNotice(true);
        return;
      }
      setAwaitingRevision(target);
      router.refresh();
    },
    [postId, revision, router],
  );

  return (
    <>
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
        loadingLatest={fetching || awaitingRevision !== null}
        onLoadLatest={loadLatest}
      />
    </>
  );
}
