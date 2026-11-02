"use client";

import { startTransition, useActionState } from "react";
import { splitWrapperClass, splitMainClass } from "@/components/splitButton";
import ScheduleDialog from "@/components/ScheduleDialog";
import {
  publishPost,
  schedulePost,
  cancelPostSchedule,
} from "@/lib/actions/posts";
import {
  publishGallery,
  scheduleGallery,
  cancelGallerySchedule,
} from "@/lib/actions/galleries";

// Publish, the schedule arrow and its dialog for one admin-list row
// (013-scheduled-posts/plan.md §8). Errors show inline and nothing redirects,
// as the row's plain Publish never did.
export default function PublishControls({
  kind,
  postId,
  scheduledAt,
}: {
  kind: "post" | "gallery";
  postId: string;
  scheduledAt: Date | null;
}) {
  const publish = (kind === "gallery" ? publishGallery : publishPost).bind(null, postId);
  const schedule = kind === "gallery" ? scheduleGallery : schedulePost;
  const cancel = (kind === "gallery" ? cancelGallerySchedule : cancelPostSchedule).bind(
    null,
    postId,
  );

  const [state, scheduleAction, pending] = useActionState(
    async (_prev: { error?: string }, formData: FormData) => schedule(postId, formData),
    {},
  );

  return (
    <div className="flex flex-col items-end gap-1">
      <div className={splitWrapperClass}>
        <form action={publish} className="flex">
          <button type="submit" className={splitMainClass}>
            Publish
          </button>
        </form>
        <ScheduleDialog
          scheduledAt={scheduledAt}
          disabled={pending}
          onSchedule={(iso) => {
            const formData = new FormData();
            formData.set("scheduledAt", iso);
            startTransition(() => scheduleAction(formData));
          }}
          onCancelSchedule={() =>
            startTransition(async () => {
              await cancel();
            })
          }
        />
      </div>
      {state.error && (
        <p role="alert" className="text-xs font-semibold text-red-600">
          {state.error}
        </p>
      )}
    </div>
  );
}
