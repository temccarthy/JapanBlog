"use client";

import { deletePost } from "@/lib/actions/posts";
import { deleteGallery } from "@/lib/actions/galleries";

// data-skip-unsaved-guard: this is a genuinely destructive action, not a
// "leave the page" one — it gets its own confirm, worded for what it
// actually does, instead of the generic unsaved-changes dialog (which
// would otherwise fire too, with misleading copy, on the edit page
// whenever the title/body happen to be mid-edit).
export default function DeletePostButton({
  postId,
  kind = "post",
  label,
  className = "font-bold text-red-600 hover:text-red-700 transition-colors",
}: {
  postId: string;
  kind?: "post" | "gallery";
  label?: string;
  className?: string;
}) {
  const noun = kind === "gallery" ? "gallery" : "post";
  const action = kind === "gallery" ? deleteGallery : deletePost;

  return (
    <form
      action={action.bind(null, postId)}
      data-skip-unsaved-guard
      onSubmit={(e) => {
        if (!window.confirm(`Delete this ${noun}? This can't be undone.`)) {
          e.preventDefault();
        }
      }}
    >
      <button type="submit" className={className}>
        {label ?? `Delete ${noun}`}
      </button>
    </form>
  );
}
