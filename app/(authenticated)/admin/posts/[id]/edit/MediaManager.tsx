"use client";

import { useRef, useState } from "react";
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
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import PostImage from "@/components/PostImage";
import VideoStill from "@/components/VideoStill";
import ExternalImageBadge from "@/components/ExternalImageBadge";
import FormError from "@/components/FormError";
import Button from "@/components/Button";
import { cn } from "@/lib/cn";
import { CloseIcon, LinkIcon, PlusIcon } from "@/components/icons";
import PhotoPicker from "./PhotoPicker";
import type { MediaItem } from "@/lib/media";
import type { MediaSession, MediaSnapshot } from "@/lib/media-session";

// Hoisted so useSensor's identity-based memoization isn't defeated by a
// fresh object literal on every render.
const POINTER_ACTIVATION_CONSTRAINT = { distance: 5 };

// Draws the photos and videos and passes on what the author does with them.
// The list, the uploads and every rule about them are the media session's
// (lib/media-session.ts); this keeps only what needs a screen: the tiles, the
// drag sensors, the link box and the "this photo is linked" question.
export default function MediaManager({
  postId,
  session,
  snapshot: { items: media, jobs, error },
  offline,
  onLinkPhoto,
  linkedCaptions,
}: {
  postId: string;
  session: MediaSession;
  snapshot: MediaSnapshot;
  // Everything here but linking a photo needs the site.
  offline: boolean;
  // Reaches into EditPostForm's body textarea (a sibling, not an ancestor
  // of this component) to insert [selection](photo:N) — see
  // EditPostClient, which owns the ref this ultimately calls. Omitted
  // entirely for a gallery, which has no long-form body to link media into
  // (010-galleries/plan.md §6) — the link button/helper text below just
  // don't render without it.
  onLinkPhoto?: (mediaIndex: number) => void;
  // The captions linking to item N, to warn before removing it. Omitted for
  // a gallery, which shows no link warning.
  linkedCaptions?: (mediaNumber: number) => string[];
}) {
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [addingLink, setAddingLink] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleAddLink() {
    if (!linkUrl.trim() || offline) return;
    setAddingLink(true);
    setLinkError(null);
    try {
      const problem = await session.addLink(linkUrl);
      if (problem) setLinkError(problem);
      else setLinkUrl("");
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

  function handleDragEnd({ active, over }: DragEndEvent) {
    if (over && !offline) session.move(String(active.id), String(over.id));
  }

  // Removing a linked photo turns its body links into plain text (there's
  // nothing left for them to point at), so say so first.
  function handleDelete(item: MediaItem, number: number) {
    const captions = linkedCaptions?.(number) ?? [];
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
    session.remove(item.id);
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
                locked={offline}
                onDelete={() => handleDelete(item, index + 1)}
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

      <FormError message={error ?? undefined} />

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
            if (e.target.files) session.addFiles(Array.from(e.target.files));
            // Lets picking the same file again fire onChange.
            e.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="ghost"
          fullWidth
          disabled={offline}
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
            disabled={offline}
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
            className="rounded-xl border-2 border-line px-4 py-2.5 w-full text-sm outline-none focus:border-brand disabled:opacity-50"
          />
          <button
            type="button"
            onClick={() => void handleAddLink()}
            disabled={offline || addingLink || linkUrl.trim() === ""}
            className="shrink-0 rounded-full bg-brand-tint text-brand-dark font-bold text-sm px-4 py-2.5 disabled:opacity-50"
          >
            {addingLink ? "Adding…" : "Add"}
          </button>
        </div>
        <FormError message={linkError ?? undefined} />
      </div>

      <PhotoPicker
        excludeId={postId}
        offline={offline}
        attachedPhotoIds={media.flatMap((m) => (m.type === "photo" ? [m.photoId] : []))}
        onAttach={session.attachExisting}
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
                    disabled={offline}
                    onClick={() => session.retry(job.jobId)}
                    className="font-bold text-brand hover:text-brand-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
  locked,
  onDelete,
  onLink,
}: {
  item: MediaItem;
  number: number;
  // Can't be moved or removed for now.
  locked: boolean;
  onDelete: () => void;
  onLink?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled: locked,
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
      className={cn(
        "relative aspect-square rounded-xl overflow-hidden border border-line",
        !locked && "touch-none cursor-grab active:cursor-grabbing",
      )}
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
        disabled={locked}
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label={item.type === "video" ? "Delete video" : "Delete photo"}
        className="absolute top-1 right-1 flex items-center justify-center size-6 rounded-full bg-white/90 text-danger hover:text-danger-dark hover:bg-surface transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
