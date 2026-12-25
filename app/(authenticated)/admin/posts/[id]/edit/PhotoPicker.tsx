"use client";

import { formatDate } from "@/lib/format-date";
import { useState } from "react";
import { fetchPostsForPicker } from "@/lib/actions/media";
import { describeMutationError } from "@/lib/mutation-error";
import { cn } from "@/lib/cn";
import PostImage from "@/components/PostImage";
import ExternalImageBadge from "@/components/ExternalImageBadge";
import Button from "@/components/Button";
import FormError from "@/components/FormError";

interface PickerPost {
  id: string;
  kind: string;
  title: string;
  publishedAt: Date | null;
  createdAt: Date;
  photos: {
    id: string;
    blobUrl: string;
    thumbUrl: string | null;
    external: boolean;
    sourceUrl: string | null;
  }[];
}

// The post and gallery editors' "pull from an existing post or gallery" picker
// (010-galleries/plan.md §6) — a thumbnail grid grouped by post rather
// than a bare title+date list, since picking photos is a visual-recall
// task on a photo-focused site (resolving spec.md §9's open question in
// favor of thumbnails).
export default function PhotoPicker({
  excludeId,
  attachedPhotoIds,
  offline,
  onAttach,
}: {
  // The post or gallery being edited, left out of the list so it can't pull
  // from itself.
  excludeId: string;
  // Photos already in the post or gallery being edited — shown as taken and
  // not selectable (attachExistingPhoto also guards this server-side).
  attachedPhotoIds: string[];
  offline: boolean;
  // The media session's attachExisting, so an attach here waits its turn
  // behind every other change.
  onAttach: (photoId: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [posts, setPosts] = useState<PickerPost[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [attaching, setAttaching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const attached = new Set(attachedPhotoIds);

  function handleOpen() {
    setOpen(true);
    if (posts !== null) return;
    setLoading(true);
    fetchPostsForPicker(excludeId)
      .then(setPosts)
      .catch((err) => setError(describeMutationError(err, "Couldn't load posts or galleries.")))
      .finally(() => setLoading(false));
  }

  function toggle(photoId: string) {
    if (attached.has(photoId)) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(photoId)) {
        next.delete(photoId);
      } else {
        next.add(photoId);
      }
      return next;
    });
  }

  async function handleAdd() {
    setAttaching(true);
    setError(null);
    try {
      const toAttach = [...selected].filter((photoId) => !attached.has(photoId));
      await Promise.all(toAttach.map((photoId) => onAttach(photoId)));
      setSelected(new Set());
      setOpen(false);
    } catch (err) {
      setError(describeMutationError(err, "Couldn't add the selected photos."));
    } finally {
      setAttaching(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={handleOpen}
        disabled={offline}
        className="text-sm font-bold text-brand hover:text-brand-dark transition-colors self-start disabled:opacity-50 disabled:cursor-not-allowed"
      >
        Pull from an existing post or gallery
      </button>
    );
  }

  return (
    <div className="rounded-xl border-2 border-line p-3 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold text-subtle">Pull from an existing post or gallery</span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="text-sm font-bold text-subtle hover:text-ink transition-colors"
        >
          Close
        </button>
      </div>

      {loading && <p className="text-sm text-subtle">Loading…</p>}
      {!loading && posts?.length === 0 && (
        <p className="text-sm text-subtle">No posts or galleries with photos yet.</p>
      )}

      <div className="flex flex-col gap-4 max-h-96 overflow-y-auto">
        {posts?.map((post) => (
          <div key={post.id} className="flex flex-col gap-1.5">
            <p className="text-sm font-bold truncate">
              {post.title === "" ? "Untitled draft" : post.title}
              {post.kind === "gallery" && (
                <span className="ml-2 rounded-full bg-hover px-2 py-0.5 text-xs font-bold text-subtle">
                  Gallery
                </span>
              )}
              <span className="ml-2 font-normal text-subtle">
                {formatDate(post.publishedAt ?? post.createdAt)}
              </span>
            </p>
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
              {post.photos.map((photo) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => toggle(photo.id)}
                  disabled={attached.has(photo.id)}
                  aria-pressed={selected.has(photo.id)}
                  className={cn(
                    "relative aspect-square rounded-lg overflow-hidden border-2 transition-colors",
                    selected.has(photo.id) ? "border-brand" : "border-transparent",
                    attached.has(photo.id) && "opacity-40 cursor-not-allowed",
                  )}
                >
                  <PostImage src={photo.thumbUrl ?? photo.blobUrl} sizes="80px" />
                  {photo.external && (
                    <ExternalImageBadge
                      sourceUrl={photo.sourceUrl}
                      className="top-1 left-1 size-5"
                    />
                  )}
                  {attached.has(photo.id) && (
                    <span className="absolute inset-x-0 bottom-0 bg-ink/70 text-center text-[0.625rem] font-bold text-white">
                      Added
                    </span>
                  )}
                  {selected.has(photo.id) && (
                    <span className="absolute inset-0 bg-brand/30" />
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <FormError message={error ?? undefined} />

      <Button
        type="button"
        size="sm"
        disabled={offline || selected.size === 0 || attaching}
        onClick={handleAdd}
        className="self-start"
      >
        {attaching
          ? "Adding…"
          : `Add ${selected.size || ""} photo${selected.size === 1 ? "" : "s"}`.trim()}
      </Button>
    </div>
  );
}
