"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { upload } from "@vercel/blob/client";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { reEncodePhoto } from "@/lib/re-encode-photo";
import { beginUpload } from "@/lib/upload-activity";
import {
  insertPhoto,
  reorderMedia,
  deleteMedia,
  findPhotoByHash,
  attachExistingPhoto,
  attachVideo,
  attachExternalImage,
} from "@/lib/actions/media";
import { describeMutationError } from "@/lib/mutation-error";
import { parseYouTubeId } from "@/lib/youtube";
import { firstLink } from "@/lib/first-link";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import ExternalImageBadge from "@/components/ExternalImageBadge";
import FormError from "@/components/FormError";
import Button from "@/components/Button";
import { CloseIcon, LinkIcon, PlusIcon } from "@/components/icons";
import PhotoPicker from "./PhotoPicker";
import type { MediaItem, MediaOrderChange } from "@/lib/media";

interface UploadJob {
  jobId: string;
  fileName: string;
  file: File;
  status: "hashing" | "encoding" | "uploading" | "saving" | "error";
  error?: string;
}

// SHA-256 of the raw, pre-re-encode file bytes — hashed before
// reEncodePhoto runs, since canvas JPEG encoding isn't guaranteed
// byte-identical across browsers/engines for the same source image, which
// would make dedup unreliable if it hashed the encoded output instead
// (010-galleries/plan.md §2).
async function hashFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

// Hoisted so useSensor's identity-based memoization isn't defeated by a
// fresh object literal on every render.
const POINTER_ACTIVATION_CONSTRAINT = { distance: 5 };

// Fully controlled — `media`/`setMedia` are owned by the parent
// (EditPostClient), not mirrored here, so the body editor's markdown
// preview (which needs the same media data for its hover-preview links)
// reads the same state this component writes, with no separate copy to
// keep in sync via an effect.
export default function MediaManager({
  postId,
  media,
  setMedia,
  onLinkPhoto,
  mediaSync,
}: {
  postId: string;
  media: MediaItem[];
  setMedia: Dispatch<SetStateAction<MediaItem[]>>;
  // Reaches into EditPostForm's body textarea (a sibling, not an ancestor
  // of this component) to insert [selection](photo:N) — see
  // EditPostClient, which owns the ref this ultimately calls. Omitted
  // entirely for a gallery, which has no long-form body to link media into
  // (010-galleries/plan.md §6) — the link button/helper text below just
  // don't render without it.
  onLinkPhoto?: (mediaIndex: number) => void;
  // Keeps the editor and the stored body's [caption](photo:N) links on their
  // photos when media is reordered or removed. `remapLocal` rewrites the
  // typed text at once; `commitMediaChange` runs the server call with saving
  // paused and adopts the body/revision it stored (the server renumbers the
  // stored body itself, in the same statement). `linkedCaptions` lists the
  // links to item N, to warn before removing it; it's passed only for a post
  // (a gallery shows no link warning).
  mediaSync?: {
    linkedCaptions?: (mediaNumber: number) => string[];
    remapLocal: (oldIds: string[], newIds: string[]) => void;
    commitMediaChange: (
      assumedOld: string[],
      run: () => Promise<MediaOrderChange | null>,
    ) => Promise<void>;
  };
}) {
  // The ids in their current order, readable from async rollbacks (which
  // would otherwise see the list as it was when the mutation started).
  const mediaIdsRef = useRef<string[]>([]);
  useEffect(() => {
    mediaIdsRef.current = media.map((m) => m.id);
  });

  // reorder/delete/insert all update `media` directly and immediately,
  // since we always know the resulting state ourselves. Deliberately NOT
  // synced via router.refresh(): that re-fetches this segment's RSC
  // payload and reconciles it into the live tree through the same
  // mechanism used for initial hydration, which fights an in-flight
  // optimistic update and throws spurious "hydrated but didn't match"
  // warnings. A failed mutation instead rolls back this state directly
  // (see catch blocks below) rather than relying on a refetch to correct
  // it.
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [addingLink, setAddingLink] = useState(false);
  // Serializes every DB-writing call (upload inserts, reorders, deletes) so
  // they land in the order they were made — each waits for the previous
  // network round-trip to finish before firing. This also keeps concurrent
  // uploads from racing on insertPhoto's own MAX(position)-then-INSERT: two
  // inserts queued through here can never read the same max position, since
  // the first one's row is already committed before the second one queries.
  // Always kept resolved (errors are caught inside each .then callback) so
  // one failure never poisons every mutation queued after it.
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mutationQueueRef = useRef<Promise<unknown>>(Promise.resolve());
  // A second, independent chain: encoding/uploading run fully in parallel
  // across jobs (a slow file shouldn't block a fast one from encoding), but
  // whichever job finishes prep first should NOT necessarily be the first
  // to claim a position — a batch of files must land in the order they
  // were picked, not the order their encode+upload happened to finish.
  // Each job awaits `myTurn` (the previous job's turn) before it's allowed
  // to chain onto mutationQueueRef, so DB inserts fire in selection order
  // even though the work leading up to them doesn't.
  const insertTurnRef = useRef<Promise<void>>(Promise.resolve());

  function updateJob(jobId: string, patch: Partial<UploadJob>) {
    setJobs((prev) => prev.map((job) => (job.jobId === jobId ? { ...job, ...patch } : job)));
  }

  // Each job runs independently — one photo failing (a rejected format,
  // a flaky network) never blocks the others, and never blocks publish.
  // `myTurn` resolves once the previous job in the same selection has
  // claimed its spot in the insert queue (not once it's fully saved) —
  // see insertTurnRef above.
  async function runJob(job: UploadJob, myTurn: Promise<void> = Promise.resolve()) {
    // Tells DraftCleanupWatcher this draft may be about to get a photo
    // (lib/upload-activity.ts). Ended in the `finally` below.
    const endUpload = beginUpload(postId);
    updateJob(job.jobId, { status: "hashing", error: undefined });
    let turnClaimed = false;
    const claimTurn = () => {
      if (turnClaimed) return;
      turnClaimed = true;
      resolveTurn();
    };
    let resolveTurn!: () => void;
    const turnClaimedPromise = new Promise<void>((resolve) => {
      resolveTurn = resolve;
    });
    insertTurnRef.current = turnClaimedPromise;

    try {
      const hash = await hashFile(job.file);
      const existing = await findPhotoByHash(hash);

      if (existing) {
        // A byte-identical file is already stored somewhere — attach to
        // it instead of encoding/uploading a duplicate
        // (010-galleries/plan.md §2). Still queued through the same
        // mutation serialization as every other insert/reorder/delete.
        updateJob(job.jobId, { status: "saving" });
        await myTurn;
        const attachment = mutationQueueRef.current.then(() =>
          attachExistingPhoto(postId, existing.id),
        );
        mutationQueueRef.current = attachment.catch(() => {});
        claimTurn();
        const item = await attachment;

        // null = the photo was deleted after the hash lookup (delete and
        // re-upload of the same file in quick succession). Fall through
        // and upload it fresh.
        if (item) {
          // Re-uploading a file already in this post returns its existing
          // attachment, which is already on screen.
          setMedia((prev) => (prev.some((m) => m.id === item.id) ? prev : [...prev, item]));
          setJobs((prev) => prev.filter((j) => j.jobId !== job.jobId));
          return;
        }
      }

      updateJob(job.jobId, { status: "encoding" });
      const { full, thumb } = await reEncodePhoto(job.file);

      updateJob(job.jobId, { status: "uploading" });
      const [fullResult, thumbResult] = await Promise.all([
        upload(`${postId}/${job.jobId}.jpg`, full, {
          access: "public",
          handleUploadUrl: "/api/photos/upload",
        }),
        upload(`${postId}/${job.jobId}-thumb.jpg`, thumb, {
          access: "public",
          handleUploadUrl: "/api/photos/upload",
        }),
      ]);

      updateJob(job.jobId, { status: "saving" });
      // Waits for its turn, then queues: encoding/uploading stay parallel
      // across jobs, but the DB insert itself is both order-gated (by
      // myTurn, against the rest of this selection) and serialized (by
      // mutationQueueRef, against every other insert/reorder/delete) so it
      // can't race on position or land out of pick order.
      await myTurn;
      const insertion = mutationQueueRef.current.then(() =>
        insertPhoto(postId, fullResult.url, thumbResult.url, hash),
      );
      mutationQueueRef.current = insertion.catch(() => {});
      claimTurn();
      const item = await insertion;

      // The server returns the existing attachment when this photo is already
      // in the post, so skip an id we already hold.
      setMedia((prev) => (prev.some((m) => m.id === item.id) ? prev : [...prev, item]));
      setJobs((prev) => prev.filter((j) => j.jobId !== job.jobId));
    } catch (error) {
      // A job that fails before claiming its turn must still claim it —
      // otherwise a rejected/flaky file would permanently stall every
      // later job in the same selection.
      claimTurn();
      updateJob(job.jobId, {
        status: "error",
        error: describeMutationError(error, "Upload failed."),
      });
    } finally {
      endUpload();
    }
  }

  // Queued through the same mutationQueueRef as every other insert/
  // reorder/delete, so a batch of picks from PhotoPicker can't race
  // insertPhoto's own position math (010-galleries/plan.md §6).
  function handleAttachExisting(photoId: string): Promise<void> {
    const attachment = mutationQueueRef.current.then(async () => {
      const item = await attachExistingPhoto(postId, photoId);
      if (!item) throw new Error("That photo was deleted and can't be added.");
      // The server returns the existing attachment for a photo already in
      // this post/gallery rather than adding it again.
      setMedia((prev) => (prev.some((m) => m.id === item.id) ? prev : [...prev, item]));
    });
    mutationQueueRef.current = attachment.catch(() => {});
    return attachment;
  }

  function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const newJobs: UploadJob[] = Array.from(fileList).map((file) => ({
      jobId: crypto.randomUUID(),
      fileName: file.name,
      file,
      status: "encoding",
    }));
    setJobs((prev) => [...prev, ...newJobs]);
    // Each job is handed the previous job's turn-claim promise (chained off
    // the shared ref) so this batch's DB inserts land in the order these
    // files were picked, regardless of which one finishes encoding/
    // uploading first.
    for (const job of newJobs) {
      const myTurn = insertTurnRef.current;
      void runJob(job, myTurn);
    }
  }

  // One box for both kinds of link (016-external-images/plan.md §4): a
  // YouTube link becomes a video exactly as before (parseYouTubeId runs
  // client-side only for immediate feedback; attachVideo re-checks it as
  // the authority, 012-video-support/plan.md §4). Any other http(s) link is
  // tried as an outside image — attachExternalImage fetches it server-side
  // and is the only judge of whether it's really an image. Both are queued
  // through mutationQueueRef so they can't race a concurrent upload/
  // reorder's position math.
  async function handleAddLink() {
    const pasted = linkUrl.trim();
    if (!pasted) return;
    // A share message ("look! https://youtu.be/…") works as well as a
    // bare link: only the first link in it is used.
    const url = firstLink(pasted) ?? pasted;
    const isYouTube = parseYouTubeId(url) !== null;
    if (!isYouTube && !looksLikeHttpUrl(url)) {
      setLinkError("That doesn't look like a YouTube or image link.");
      return;
    }

    setAddingLink(true);
    setLinkError(null);
    const attachment = mutationQueueRef.current.then(async (): Promise<MediaItem | string> => {
      if (isYouTube) return attachVideo(postId, url);
      const result = await attachExternalImage(postId, url);
      return result.ok ? result.item : result.error;
    });
    mutationQueueRef.current = attachment.catch(() => {});
    try {
      const outcome = await attachment;
      if (typeof outcome === "string") {
        setLinkError(outcome);
        return;
      }
      // The server returns the existing attachment for an image link
      // already in this post/gallery rather than adding it again.
      setMedia((prev) => (prev.some((m) => m.id === outcome.id) ? prev : [...prev, outcome]));
      setLinkUrl("");
    } catch (error) {
      setLinkError(
        describeMutationError(
          error,
          isYouTube ? "Couldn't add that video." : "Couldn't add that image.",
        ),
      );
    } finally {
      setAddingLink(false);
    }
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: POINTER_ACTIVATION_CONSTRAINT }),
    // Without this, dragging tiles to reorder them was mouse/touch-only —
    // a keyboard-focused tile (dnd-kit's own listeners give it a
    // tabIndex/role already) did nothing on Enter/arrow keys.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const fromIndex = media.findIndex((m) => m.id === active.id);
    const toIndex = media.findIndex((m) => m.id === over.id);
    if (fromIndex === -1 || toIndex === -1) return;

    const reordered = arrayMove(media, fromIndex, toIndex);
    setMedia(reordered);
    setMutationError(null);
    const oldIds = media.map((m) => m.id);
    const newIds = reordered.map((m) => m.id);
    mediaSync?.remapLocal(oldIds, newIds);

    // Chained on the queue (not just started fresh) so this drag's network
    // call waits for any earlier one still in flight, guaranteeing they
    // resolve — and land in the DB — in the order they were made.
    const commit = () => reorderMedia(postId, newIds);
    mutationQueueRef.current = mutationQueueRef.current.then(() =>
      (mediaSync ? mediaSync.commitMediaChange(oldIds, commit) : commit().then(() => {})).catch((error) => {
        const message = describeMutationError(error, "Reorder failed.");
        // Undo just this drag, against whatever's current — not a snapshot
        // from before the drag. A snapshot would also discard any other
        // mutation that already landed while this one was in flight.
        setMedia((current) => {
          const from = current.findIndex((m) => m.id === active.id);
          const to = current.findIndex((m) => m.id === over.id);
          if (from === -1 || to === -1) return current;
          return arrayMove(current, from, to);
        });
        const ids = mediaIdsRef.current;
        const from = ids.findIndex((id) => id === active.id);
        const to = ids.findIndex((id) => id === over.id);
        if (from !== -1 && to !== -1) mediaSync?.remapLocal(ids, arrayMove(ids, from, to));
        setMutationError(message);
      }),
    );
  }

  function handleDelete(mediaId: string) {
    const originalIndex = media.findIndex((m) => m.id === mediaId);
    const deletedItem = media[originalIndex];

    // Removing a linked photo turns its body links into plain text (there's
    // nothing left for them to point at), so say so first.
    const captions = mediaSync?.linkedCaptions?.(originalIndex + 1) ?? [];
    if (captions.length > 0) {
      const shown = captions.slice(0, 3).map((c) => `"${c}"`);
      const more = captions.length > 3 ? ` and ${captions.length - 3} more` : "";
      if (
        !window.confirm(
          `${shown.join(", ")}${more} link${captions.length === 1 ? "s" : ""} to this photo. Remove it anyway? ${captions.length === 1 ? "That link" : "Those links"} will become plain text.`,
        )
      ) {
        return;
      }
    }

    const idsBefore = media.map((m) => m.id);
    setMedia((prev) => prev.filter((m) => m.id !== mediaId));
    setMutationError(null);
    mediaSync?.remapLocal(
      idsBefore,
      idsBefore.filter((id) => id !== mediaId),
    );

    const commit = () => deleteMedia(postId, mediaId);
    mutationQueueRef.current = mutationQueueRef.current.then(() =>
      (mediaSync ? mediaSync.commitMediaChange(idsBefore, commit) : commit().then(() => {})).catch((error) => {
        // requireAuthor() inside deleteMedia redirects to /login on a stale
        // session via a thrown NEXT_REDIRECT error. describeMutationError
        // rethrows that so it reaches Next's own boundary and actually
        // navigates — swallowing it here as a normal failure is what
        // produced the minified React error #441 crash.
        const message = describeMutationError(error, "Delete failed.");
        // Re-insert into whatever's current, not a stale snapshot — same
        // reasoning as move()'s rollback above.
        setMedia((current) => {
          if (current.some((m) => m.id === mediaId)) return current;
          const next = [...current];
          next.splice(Math.min(originalIndex, next.length), 0, deletedItem);
          return next;
        });
        // Puts the numbers of the links after it back. The removed photo's
        // own links were already turned into plain text locally and stay
        // that way: the server changed nothing (the stored body is
        // untouched), and the next save writes the local text.
        const ids = mediaIdsRef.current;
        if (!ids.includes(mediaId)) {
          const restored = [...ids];
          restored.splice(Math.min(originalIndex, restored.length), 0, mediaId);
          mediaSync?.remapLocal(ids, restored);
        }
        setMutationError(message);
      }),
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <DndContext
        // Explicit id — without one, dnd-kit derives its aria-describedby
        // id from a shared, module-level counter that increments on every
        // DndContext mount across the page. That counter can land on a
        // different value between the server's single SSR pass and the
        // client (e.g. once another dynamically-loaded client component,
        // like LocationPicker, shares this same page), producing a
        // hydration mismatch on this exact attribute. A fixed id sidesteps
        // the counter entirely.
        id="photo-manager-dnd"
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={media.map((m) => m.id)} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
            {media.map((item, index) => (
              <SortableMediaTile
                key={item.id}
                item={item}
                number={index + 1}
                onDelete={() => handleDelete(item.id)}
                onLink={onLinkPhoto ? () => onLinkPhoto(index) : undefined}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {onLinkPhoto && media.length > 0 && (
        <p className="text-xs text-subtle">
          Select text in the body above, then click{" "}
          <LinkIcon className="inline-block size-3 -mt-0.5" /> on a photo or video to link it there
          — or write <code className="font-mono">[caption](photo:1)</code> by hand. Links follow
          their photo when you reorder; removing a photo turns its links into plain text.
        </p>
      )}

      <FormError message={mutationError ?? undefined} />

      {/* A big button rather than the browser's own "Choose Files" input,
          which reads as unfinished on a phone. The real input is hidden and
          opened by the button. */}
      <div className="flex flex-col gap-1.5">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            handleFiles(e.target.files);
            // Lets picking the same file again fire onChange.
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="ghost"
          fullWidth
          onClick={() => fileInputRef.current?.click()}
        >
          <PlusIcon className="size-[18px]" />
          Add photos
        </Button>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-subtle">Add from a link</span>
        <div className="flex gap-2">
          <input
            type="text"
            inputMode="url"
            value={linkUrl}
            onChange={(e) => {
              setLinkUrl(e.target.value);
              setLinkError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleAddLink();
              }
            }}
            placeholder="Paste a YouTube or image link…"
            aria-label="YouTube or image link"
            className="rounded-xl border-2 border-line px-4 py-2.5 w-full text-sm outline-none focus:border-brand"
          />
          <button
            type="button"
            onClick={() => void handleAddLink()}
            disabled={addingLink || linkUrl.trim() === ""}
            className="shrink-0 rounded-full bg-brand-tint text-brand-dark font-bold text-sm px-4 py-2.5 disabled:opacity-50"
          >
            {addingLink ? "Adding…" : "Add"}
          </button>
        </div>
        <FormError message={linkError ?? undefined} />
      </div>

      <PhotoPicker
        excludeId={postId}
        attachedPhotoIds={media.flatMap((m) => (m.type === "photo" ? [m.photoId] : []))}
        onAttach={handleAttachExisting}
      />

      {jobs.length > 0 && (
        <ul className="flex flex-col gap-2">
          {jobs.map((job) => (
            <li key={job.jobId} className="flex items-center gap-2 text-sm">
              <span className="truncate max-w-[12rem] font-semibold">{job.fileName}</span>
              <span className="text-subtle">{job.status}</span>
              {job.status === "error" && (
                <>
                  <span className="text-danger">{job.error}</span>
                  <button
                    type="button"
                    onClick={() => runJob(job)}
                    className="font-bold text-brand hover:text-brand-dark transition-colors"
                  >
                    Retry
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SortableMediaTile({
  item,
  number,
  onDelete,
  onLink,
}: {
  item: MediaItem;
  number: number;
  onDelete: () => void;
  onLink?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
      }}
      {...attributes}
      {...listeners}
      className="relative aspect-square rounded-xl overflow-hidden border border-line touch-none cursor-grab active:cursor-grabbing"
    >
      {item.type === "photo" ? (
        <>
          <PostImage
            src={item.thumbUrl ?? item.blobUrl}
            sizes="(max-width: 640px) 33vw, 200px"
            seed={item.id}
          />
          {item.external && <ExternalImageBadge sourceUrl={item.sourceUrl} />}
        </>
      ) : (
        <VideoStill
          youtubeId={item.youtubeId}
          seed={item.id}
          sizes="(max-width: 640px) 33vw, 200px"
        />
      )}
      <span className="absolute top-1 left-1 flex items-center justify-center size-6 rounded-full bg-white/90 text-xs font-bold text-ink">
        {number}
      </span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label={item.type === "video" ? "Delete video" : "Delete photo"}
        className="absolute top-1 right-1 flex items-center justify-center size-6 rounded-full bg-white/90 text-danger hover:text-danger-dark hover:bg-surface transition-colors"
      >
        <CloseIcon className="size-3.5" />
      </button>
      {onLink && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onLink();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label={`Insert link to item ${number}`}
          title={`Insert link to item ${number}`}
          className="absolute bottom-1 right-1 flex items-center justify-center size-6 rounded-full bg-white/90 text-brand hover:text-brand-dark hover:bg-surface transition-colors"
        >
          <LinkIcon className="size-3.5" />
        </button>
      )}
    </div>
  );
}

// Client-side pre-check only — lib/external-image.ts's
// parseExternalImageUrl, run server-side, is the authority.
function looksLikeHttpUrl(input: string): boolean {
  try {
    const { protocol } = new URL(input);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}
