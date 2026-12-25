"use client";

import { deleteContent } from "@/lib/actions/content";

// data-skip-unsaved-guard: this is a genuinely destructive action, not a
// "leave the page" one — it gets its own confirm, worded for what it
// actually does, instead of the generic unsaved-changes dialog (which
// would otherwise fire too, with misleading copy, on the edit page
// whenever the title/body happen to be mid-edit).
export default function DeletePostButton({
  postId,
  kind = "post",
  label,
  className = "font-bold text-danger hover:text-danger-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed",
  disabled,
}: {
  postId: string;
  kind?: "post" | "gallery";
  label?: string;
  className?: string;
  disabled?: boolean;
}) {
  const noun = kind === "gallery" ? "gallery" : "post";

  return (
    <form
      action={deleteContent.bind(null, postId)}
      data-skip-unsaved-guard
      onSubmit={(e) => {
        if (!window.confirm(`Delete this ${noun}? This can't be undone.`)) {
          e.preventDefault();
        }
      }}
    >
      <button type="submit" disabled={disabled} className={className}>
        {label ?? `Delete ${noun}`}
      </button>
    </form>
  );
}
