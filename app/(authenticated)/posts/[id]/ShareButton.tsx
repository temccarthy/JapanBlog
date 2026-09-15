"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import Button from "@/components/Button";
import { ShareIcon } from "@/components/icons";

const TOAST_DURATION_MS = 2500;

export default function ShareButton({ fullWidth }: { fullWidth?: boolean } = {}) {
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  async function handleClick() {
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
        aria-label="Share"
      >
        <ShareIcon className="size-[18px]" />
        <span className="hidden sm:inline">Share</span>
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
