"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { createDraftPost } from "@/lib/actions/posts";
import { createDraftGallery } from "@/lib/actions/galleries";
import Button from "@/components/Button";
import { PlusIcon } from "@/components/icons";
import { cn } from "@/lib/cn";

// useFormStatus has to be read by a child of the <form>, not the
// component rendering the <form> itself — hence these two tiny submit
// buttons instead of reading `pending` in NewPostButton directly. Without
// this, a rapid double-click (or a slow network) fires createDraftContent
// twice before the first redirect lands, creating two empty drafts —
// only one of which the browser actually navigates to, leaving the other
// an orphan no DraftCleanupWatcher will ever mount for.
function FabSubmit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={label}
      className="size-14 md:h-12 md:w-auto md:px-5 rounded-full bg-brand hover:bg-brand-dark transition-colors text-white shadow-lg flex items-center justify-center gap-2 font-bold disabled:opacity-60 disabled:cursor-not-allowed"
    >
      <PlusIcon className="size-6 md:size-[18px]" />
      <span className="hidden md:inline">{label}</span>
    </button>
  );
}

function InlineSubmit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    // Only the admin list uses this; below sm it shortens to "New" so it
    // fits beside the kind switch and the subscriptions button.
    <Button
      type="submit"
      disabled={pending}
      aria-label={label}
      className="px-4 sm:px-6"
    >
      <PlusIcon className="size-[18px]" />
      <span className="sm:hidden">New</span>
      <span className="hidden sm:inline">{label}</span>
    </Button>
  );
}

// Hides while the page scrolls down (it would sit on top of the card titles
// being read) and returns as soon as the reader scrolls back up.
function useHiddenWhileScrollingDown(): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let lastY = window.scrollY;
    function onScroll() {
      const y = window.scrollY;
      // Ignore tiny movements (touch jitter, iOS rubber-banding).
      if (Math.abs(y - lastY) < 8) return;
      setHidden(y > lastY && y > 80);
      lastY = y;
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return hidden;
}

function FabForm({ action, label }: { action: () => Promise<void>; label: string }) {
  const hidden = useHiddenWhileScrollingDown();
  return (
    <form
      action={action}
      className={cn(
        "fixed z-20 bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 md:right-6 transition-all duration-200",
        hidden && "translate-y-24 opacity-0 pointer-events-none",
      )}
    >
      <FabSubmit label={label} />
    </form>
  );
}

// A <form> submit, not a Link — createDraftPost/createDraftGallery create
// a row as a side effect, so it has to be triggered by an explicit click
// (POST semantics), never by just visiting a GET route.
export default function NewPostButton({
  kind = "post",
  variant = "inline",
}: {
  kind?: "post" | "gallery";
  variant?: "inline" | "fab";
}) {
  const action = kind === "gallery" ? createDraftGallery : createDraftPost;
  const label = kind === "gallery" ? "New gallery" : "New post";

  if (variant === "fab") {
    return <FabForm action={action} label={label} />;
  }

  return (
    <form action={action}>
      <InlineSubmit label={label} />
    </form>
  );
}
