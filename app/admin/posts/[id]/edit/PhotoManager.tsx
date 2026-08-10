"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { upload } from "@vercel/blob/client";
import { reEncodePhoto } from "@/lib/re-encode-photo";
import { insertPhoto, reorderPhotos, deletePhoto } from "@/lib/actions/photos";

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
  // Serializes reorder/delete Server Action calls so rapid clicks persist
  // in the order they were made — each waits for the previous network
  // round-trip to finish before firing, so a slower earlier request can't
  // resolve after a faster later one and silently revert it.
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
      const photo = await insertPhoto(postId, result.url);

      setPhotos((prev) => [...prev, photo]);
      setJobs((prev) => prev.filter((j) => j.jobId !== job.jobId));
    } catch (error) {
      updateJob(job.jobId, {
        status: "error",
        error: error instanceof Error ? error.message : "Upload failed.",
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

    const previous = photos;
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
        setPhotos(previous);
        setMutationError(
          error instanceof Error ? error.message : "Reorder failed.",
        );
      }),
    );
  }

  function handleDelete(photoId: string) {
    const previous = photos;
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    setMutationError(null);

    mutationQueueRef.current = mutationQueueRef.current.then(() =>
      deletePhoto(photoId).catch((error) => {
        setPhotos(previous);
        setMutationError(
          error instanceof Error ? error.message : "Delete failed.",
        );
      }),
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        {photos.map((photo, index) => (
          <div
            key={photo.id}
            className="relative aspect-square border rounded overflow-hidden"
          >
            {/* unoptimized: photos are already downscaled/compressed
                client-side before upload (lib/re-encode-photo.ts), so
                Next's Image Optimizer would just be redundant re-work —
                and its SSRF guard can false-positive on Blob's hostname
                depending on the resolving network path (e.g. NAT64). The
                browser fetches directly from Blob storage instead. */}
            <Image
              src={photo.blobUrl}
              alt=""
              fill
              sizes="(max-width: 640px) 33vw, 200px"
              className="object-cover"
              unoptimized
            />
            <div className="absolute bottom-0 inset-x-0 flex items-center justify-between px-1 py-0.5 bg-white/80 text-xs text-gray-900">
              <button
                type="button"
                onClick={() => move(index, -1)}
                disabled={index === 0}
                aria-label="Move up"
                className="disabled:text-gray-400"
              >
                ↑
              </button>
              <button
                type="button"
                onClick={() => move(index, 1)}
                disabled={index === photos.length - 1}
                aria-label="Move down"
                className="disabled:text-gray-400"
              >
                ↓
              </button>
              <button
                type="button"
                onClick={() => handleDelete(photo.id)}
                className="text-red-600"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {mutationError && (
        <p role="alert" className="text-red-600 text-sm">
          {mutationError}
        </p>
      )}

      <label className="flex flex-col gap-1">
        <span>Add photos</span>
        <input
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => handleFiles(e.target.files)}
        />
      </label>

      {jobs.length > 0 && (
        <ul className="flex flex-col gap-2">
          {jobs.map((job) => (
            <li key={job.jobId} className="flex items-center gap-2 text-sm">
              <span className="truncate max-w-[12rem]">{job.fileName}</span>
              <span className="text-gray-600">{job.status}</span>
              {job.status === "error" && (
                <>
                  <span className="text-red-600">{job.error}</span>
                  <button
                    type="button"
                    onClick={() => runJob(job)}
                    className="underline"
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
