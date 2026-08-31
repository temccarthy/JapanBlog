"use client";

import { useRef, useState, type Dispatch, type SetStateAction } from "react";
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
import {
  insertPhoto,
  reorderPhotos,
  deletePhoto,
  findPhotoByHash,
  attachExistingPhoto,
} from "@/lib/actions/photos";
import { describeMutationError } from "@/lib/mutation-error";
import PostImage from "@/components/PostImage";
import FormError from "@/components/FormError";
import { CloseIcon, LinkIcon } from "@/components/icons";
import PhotoPicker from "./PhotoPicker";

export interface Photo {
  id: string;
  blobUrl: string;
  thumbUrl: string | null;
  position: number;
}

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

// Fully controlled — `photos`/`setPhotos` are owned by the parent
// (EditPostClient), not mirrored here, so the body editor's markdown
// preview (which needs the same photo data for its hover-preview links)
// reads the same state this component writes, with no separate copy to
// keep in sync via an effect.
export default function PhotoManager({
  postId,
  kind = "post",
  photos,
  setPhotos,
  onLinkPhoto,
}: {
  postId: string;
  kind?: "post" | "gallery";
  photos: Photo[];
  setPhotos: Dispatch<SetStateAction<Photo[]>>;
  // Reaches into EditPostForm's body textarea (a sibling, not an ancestor
  // of this component) to insert [selection](photo:N) — see
  // EditPostClient, which owns the ref this ultimately calls. Omitted
  // entirely for a gallery, which has no long-form body to link photos
  // into (010-galleries/plan.md §6) — the link button/helper text below
  // just don't render without it.
  onLinkPhoto?: (photoIndex: number) => void;
}) {
  // reorder/delete/insert all update `photos` directly and immediately,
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
  // Serializes every DB-writing call (upload inserts, reorders, deletes) so
  // they land in the order they were made — each waits for the previous
  // network round-trip to finish before firing. This also keeps concurrent
  // uploads from racing on insertPhoto's own MAX(position)-then-INSERT: two
  // inserts queued through here can never read the same max position, since
  // the first one's row is already committed before the second one queries.
  // Always kept resolved (errors are caught inside each .then callback) so
  // one failure never poisons every mutation queued after it.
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
    setJobs((prev) =>
      prev.map((job) => (job.jobId === jobId ? { ...job, ...patch } : job)),
    );
  }

  // Each job runs independently — one photo failing (a rejected format,
  // a flaky network) never blocks the others, and never blocks publish.
  // `myTurn` resolves once the previous job in the same selection has
  // claimed its spot in the insert queue (not once it's fully saved) —
  // see insertTurnRef above.
  async function runJob(job: UploadJob, myTurn: Promise<void> = Promise.resolve()) {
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
        const photo = await attachment;

        setPhotos((prev) => [...prev, photo]);
        setJobs((prev) => prev.filter((j) => j.jobId !== job.jobId));
        return;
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
      const photo = await insertion;

      setPhotos((prev) => [...prev, photo]);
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
    }
  }

  // Queued through the same mutationQueueRef as every other insert/
  // reorder/delete, so a batch of picks from PhotoPicker can't race
  // insertPhoto's own position math (010-galleries/plan.md §6).
  function handleAttachExisting(photoId: string): Promise<void> {
    const attachment = mutationQueueRef.current.then(async () => {
      const photo = await attachExistingPhoto(postId, photoId);
      setPhotos((prev) => [...prev, photo]);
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

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: POINTER_ACTIVATION_CONSTRAINT }),
    // Without this, dragging photos to reorder them was mouse/touch-only —
    // a keyboard-focused tile (dnd-kit's own listeners give it a
    // tabIndex/role already) did nothing on Enter/arrow keys.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const fromIndex = photos.findIndex((p) => p.id === active.id);
    const toIndex = photos.findIndex((p) => p.id === over.id);
    if (fromIndex === -1 || toIndex === -1) return;

    const reordered = arrayMove(photos, fromIndex, toIndex);
    setPhotos(reordered);
    setMutationError(null);

    // Chained on the queue (not just started fresh) so this drag's network
    // call waits for any earlier one still in flight, guaranteeing they
    // resolve — and land in the DB — in the order they were made.
    mutationQueueRef.current = mutationQueueRef.current.then(() =>
      reorderPhotos(
        postId,
        reordered.map((p) => p.id),
      ).catch((error) => {
        const message = describeMutationError(error, "Reorder failed.");
        // Undo just this drag, against whatever's current — not a snapshot
        // from before the drag. A snapshot would also discard any other
        // mutation that already landed while this one was in flight.
        setPhotos((current) => {
          const from = current.findIndex((p) => p.id === active.id);
          const to = current.findIndex((p) => p.id === over.id);
          if (from === -1 || to === -1) return current;
          return arrayMove(current, from, to);
        });
        setMutationError(message);
      }),
    );
  }

  function handleDelete(photoId: string) {
    const originalIndex = photos.findIndex((p) => p.id === photoId);
    const deletedPhoto = photos[originalIndex];
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    setMutationError(null);

    mutationQueueRef.current = mutationQueueRef.current.then(() =>
      deletePhoto(postId, photoId).catch((error) => {
        // requireAuthor() inside deletePhoto redirects to /login on a stale
        // session via a thrown NEXT_REDIRECT error. describeMutationError
        // rethrows that so it reaches Next's own boundary and actually
        // navigates — swallowing it here as a normal failure is what
        // produced the minified React error #441 crash.
        const message = describeMutationError(error, "Delete failed.");
        // Re-insert into whatever's current, not a stale snapshot — same
        // reasoning as move()'s rollback above.
        setPhotos((current) => {
          if (current.some((p) => p.id === photoId)) return current;
          const next = [...current];
          next.splice(Math.min(originalIndex, next.length), 0, deletedPhoto);
          return next;
        });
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
        <SortableContext items={photos.map((p) => p.id)} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
            {photos.map((photo, index) => (
              <SortablePhoto
                key={photo.id}
                photo={photo}
                number={index + 1}
                onDelete={() => handleDelete(photo.id)}
                onLink={onLinkPhoto ? () => onLinkPhoto(index) : undefined}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {onLinkPhoto && photos.length > 0 && (
        <p className="text-xs text-subtle">
          Select text in the body above, then click{" "}
          <LinkIcon className="inline-block size-3 -mt-0.5" /> on a photo to
          link it there — or write{" "}
          <code className="font-mono">[caption](photo:1)</code> by hand.
          Reordering photos changes their numbers.
        </p>
      )}

      <FormError message={mutationError ?? undefined} />

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-subtle">Add photos</span>
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => handleFiles(e.target.files)}
          className="rounded-xl border-2 border-dashed border-line px-4 py-3 w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-brand-tint file:text-brand-dark file:font-bold file:px-4 file:py-2"
        />
      </label>

      {kind === "gallery" && <PhotoPicker onAttach={handleAttachExisting} />}

      {jobs.length > 0 && (
        <ul className="flex flex-col gap-2">
          {jobs.map((job) => (
            <li key={job.jobId} className="flex items-center gap-2 text-sm">
              <span className="truncate max-w-[12rem] font-semibold">{job.fileName}</span>
              <span className="text-subtle">{job.status}</span>
              {job.status === "error" && (
                <>
                  <span className="text-red-600">{job.error}</span>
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

function SortablePhoto({
  photo,
  number,
  onDelete,
  onLink,
}: {
  photo: Photo;
  number: number;
  onDelete: () => void;
  onLink?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: photo.id });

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
      <PostImage
        src={photo.thumbUrl ?? photo.blobUrl}
        sizes="(max-width: 640px) 33vw, 200px"
      />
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
        aria-label="Delete photo"
        className="absolute top-1 right-1 flex items-center justify-center size-6 rounded-full bg-white/90 text-red-600 hover:text-red-700 hover:bg-white transition-colors"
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
          aria-label={`Insert link to photo ${number}`}
          title={`Insert link to photo ${number}`}
          className="absolute bottom-1 right-1 flex items-center justify-center size-6 rounded-full bg-white/90 text-brand hover:text-brand-dark hover:bg-white transition-colors"
        >
          <LinkIcon className="size-3.5" />
        </button>
      )}
    </div>
  );
}
