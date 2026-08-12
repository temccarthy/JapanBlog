"use client";

import { deletePost } from "@/lib/actions/posts";

// data-skip-unsaved-guard: this is a genuinely destructive action, not a
// "leave the page" one — it gets its own confirm, worded for what it
// actually does, instead of the generic unsaved-changes dialog (which
// would otherwise fire too, with misleading copy, on the edit page
// whenever the title/body happen to be mid-edit).
export default function DeletePostButton({
  postId,
  label = "Delete post",
  className = "font-bold text-red-600 hover:text-red-700 transition-colors",
}: {
  postId: string;
  label?: string;
  className?: string;
}) {
  return (
    <form
      action={deletePost.bind(null, postId)}
      data-skip-unsaved-guard
      onSubmit={(e) => {
        if (!window.confirm("Delete this post? This can't be undone.")) {
          e.preventDefault();
        }
      }}
    >
      <button type="submit" className={className}>
        {label}
      </button>
    </form>
  );
}
