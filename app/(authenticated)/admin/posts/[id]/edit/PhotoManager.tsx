"use client";

import { useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { reEncodePhoto } from "@/lib/re-encode-photo";
import { insertPhoto, reorderPhotos, deletePhoto } from "@/lib/actions/photos";
import { describeMutationError } from "@/lib/mutation-error";
import PostImage from "@/components/PostImage";
import FormError from "@/components/FormError";

interface Photo {
  id: string;
  blobUrl: string;
  position: number;
}

interface UploadJob {
  jobId: string;
  fileName: string;
  file: File;
  status: "encoding" | "uploading" | "saving" | "error";
  error?: string;
}

export default function PhotoManager({
  postId,
  photos: initialPhotos,
}: {
  postId: string;
  photos: Photo[];
}) {
  // Owned locally from here on — reorder/delete/insert all update this
  // directly and immediately, since we always know the resulting state
  // ourselves. Deliberately NOT synced via router.refresh(): that re-fetches
  // this segment's RSC payload and reconciles it into the live tree through
  // the same mechanism used for initial hydration, which fights an
  // in-flight optimistic update and throws spurious "hydrated but didn't
  // match" warnings. A failed mutation instead rolls back this state
  // directly (see catch blocks below) rather than relying on a refetch to
  // correct it.
  const [photos, setPhotos] = useState<Photo[]>(initialPhotos);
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

  function updateJob(jobId: string, patch: Partial<UploadJob>) {
    setJobs((prev) =>
      prev.map((job) => (job.jobId === jobId ? { ...job, ...patch } : job)),
    );
  }

  // Each job runs independently — one photo failing (a rejected format,
  // a flaky network) never blocks the others, and never blocks publish.
  async function runJob(job: UploadJob) {
    updateJob(job.jobId, { status: "encoding", error: undefined });
    try {
      const encoded = await reEncodePhoto(job.file);

      updateJob(job.jobId, { status: "uploading" });
      const result = await upload(`${postId}/${job.jobId}.jpg`, encoded, {
        access: "public",
        handleUploadUrl: "/api/photos/upload",
      });

      updateJob(job.jobId, { status: "saving" });
      // Queued (not called directly): encoding/uploading stay parallel
      // across jobs, but the DB insert itself is serialized against every
      // other insert/reorder/delete so it can't race on position.
      const insertion = mutationQueueRef.current.then(() =>
        insertPhoto(postId, result.url),
      );
      mutationQueueRef.current = insertion.catch(() => {});
      const photo = await insertion;

      setPhotos((prev) => [...prev, photo]);
      setJobs((prev) => prev.filter((j) => j.jobId !== job.jobId));
    } catch (error) {
      updateJob(job.jobId, {
        status: "error",
        error: describeMutationError(error, "Upload failed."),
      });
    }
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
    for (const job of newJobs) void runJob(job);
  }

  function move(index: number, direction: -1 | 1) {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= photos.length) return;

    const movedId = photos[index].id;
    const reordered = [...photos];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setPhotos(reordered);
    setMutationError(null);

    // Chained on the queue (not just started fresh) so this click's network
    // call waits for any earlier one still in flight, guaranteeing they
    // resolve — and land in the DB — in the order they were clicked.
    mutationQueueRef.current = mutationQueueRef.current.then(() =>
      reorderPhotos(
        postId,
        reordered.map((p) => p.id),
      ).catch((error) => {
        const message = describeMutationError(error, "Reorder failed.");
        // Undo just this move, against whatever's current — not a snapshot
        // from before the click. A snapshot would also discard any other
        // mutation that already landed while this one was in flight.
        setPhotos((current) => {
          const from = current.findIndex((p) => p.id === movedId);
          const to = from - direction;
          if (from === -1 || to < 0 || to >= current.length) return current;
          const next = [...current];
          const [m] = next.splice(from, 1);
          next.splice(to, 0, m);
          return next;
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
      deletePhoto(photoId).catch((error) => {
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
      <div className="grid grid-cols-3 gap-2">
        {photos.map((photo, index) => (
          <div
            key={photo.id}
            className="relative aspect-square rounded-xl overflow-hidden border border-line"
          >
            <PostImage
              src={photo.blobUrl}
              sizes="(max-width: 640px) 33vw, 200px"
            />
            <div className="absolute bottom-0 inset-x-0 flex items-center justify-between px-1.5 py-1 bg-white/90 text-xs font-bold">
              <button
                type="button"
                onClick={() => move(index, -1)}
                disabled={index === 0}
                aria-label="Move up"
                className="text-ink hover:text-brand disabled:text-line disabled:hover:text-line transition-colors px-1"
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => move(index, 1)}
                disabled={index === photos.length - 1}
                aria-label="Move down"
                className="text-ink hover:text-brand disabled:text-line disabled:hover:text-line transition-colors px-1"
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => handleDelete(photo.id)}
                className="text-red-600 hover:text-red-700 transition-colors px-1"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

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
