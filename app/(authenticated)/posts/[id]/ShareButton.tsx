"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import Button from "@/components/Button";
import { ShareIcon } from "@/components/icons";

const TOAST_DURATION_MS = 2500;

export default function ShareButton({
  fullWidth,
  title,
  label = "Share",
}: {
  fullWidth?: boolean;
  // Passed to the native share sheet as the message title.
  title?: string;
  // "Copy preview link" on a draft: readers can't open it, so it shouldn't
  // read as a way to share the post with them.
  label?: string;
} = {}) {
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  async function handleClick() {
    // The phone's own share sheet (Messages, WhatsApp, Mail) is the path
    // this site's short links are built for; copying is the fallback where
    // it doesn't exist (most desktop browsers).
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url: window.location.href });
        return;
      } catch (err) {
        // The reader closed the sheet: not an error, nothing to report.
        if (err instanceof DOMException && err.name === "AbortError") return;
        // Anything else: fall through to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(window.location.href);
      setToast("Link copied to clipboard");
    } catch {
      setToast("Couldn't copy the link");
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        fullWidth={fullWidth}
        onClick={handleClick}
        aria-label={label}
      >
        <ShareIcon className="size-[18px]" />
        <span>{label}</span>
      </Button>

      <div
        role="status"
        aria-live="polite"
        className={cn(
          "fixed left-1/2 -translate-x-1/2 z-20 bottom-[calc(5rem+env(safe-area-inset-bottom))]",
          "bg-ink text-white text-sm font-semibold px-4 py-2.5 rounded-full shadow-lg",
          "transition-all duration-200",
          toast ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2 pointer-events-none",
        )}
      >
        {toast}
      </div>
    </>
  );
}
