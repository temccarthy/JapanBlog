"use client";

import { useFormStatus } from "react-dom";
import { createDraftPost } from "@/lib/actions/posts";
import Button from "@/components/Button";
import { PlusIcon } from "@/components/icons";

// useFormStatus has to be read by a child of the <form>, not the
// component rendering the <form> itself — hence these two tiny submit
// buttons instead of reading `pending` in NewPostButton directly. Without
// this, a rapid double-click (or a slow network) fires createDraftPost
// twice before the first redirect lands, creating two empty drafts —
// only one of which the browser actually navigates to, leaving the other
// an orphan no DraftCleanupWatcher will ever mount for.
function FabSubmit() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label="New post"
      className="size-14 md:h-12 md:w-auto md:px-5 rounded-full bg-brand hover:bg-brand-dark transition-colors text-white shadow-lg flex items-center justify-center gap-2 font-bold disabled:opacity-60 disabled:cursor-not-allowed"
    >
      <PlusIcon className="size-6 md:size-[18px]" />
      <span className="hidden md:inline">New post</span>
    </button>
  );
}

function InlineSubmit() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending}>
      <PlusIcon className="size-[18px]" />
      New post
    </Button>
  );
}

// A <form> submit, not a Link — createDraftPost creates a row as a side
// effect, so it has to be triggered by an explicit click (POST semantics),
// never by just visiting a GET route.
export default function NewPostButton({
  variant = "inline",
}: {
  variant?: "inline" | "fab";
}) {
  if (variant === "fab") {
    return (
      <form
        action={createDraftPost}
        className="fixed z-20 bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 md:right-6"
      >
        <FabSubmit />
      </form>
    );
  }

  return (
    <form action={createDraftPost}>
      <InlineSubmit />
    </form>
  );
}
