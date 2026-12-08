"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

// The end of a list (specs/020-load-as-you-scroll/plan.md §4): 終 ("end")
// in a small indigo square, like a seal stamped at the end of a letter.
// It's a real button; pressing it stamps (scale down and back) and shows
// the caption, which then stays. Pressing again only replays the stamp.
// The caption is also the button's name, and the list's live region has
// already announced it, so screen-reader users get the same message
// without pressing.
export default function EndSeal({ caption }: { caption: string }) {
  const [captionShown, setCaptionShown] = useState(false);
  const [stamping, setStamping] = useState(false);

  return (
    <div className="mt-12 flex flex-col items-center">
      <button
        type="button"
        aria-label={caption}
        onClick={() => {
          setCaptionShown(true);
          setStamping(true);
        }}
        // 4px around the 36px seal makes a 44px tap target.
        className="rounded-lg p-1"
      >
        <span
          aria-hidden="true"
          onAnimationEnd={() => setStamping(false)}
          className={cn(
            "flex size-9 items-center justify-center rounded-[6px] border-[1.5px] border-brand",
            "font-display font-semibold text-[1.375rem] leading-none text-brand",
            stamping && "seal-stamp",
          )}
        >
          終
        </span>
      </button>
      {/* Its line is held from the start (hidden, which also keeps it from
          screen readers until shown), so pressing the seal at the very
          bottom of the page doesn't grow the page under the reader's thumb. */}
      <p className={cn("mt-2 text-sm text-subtle", !captionShown && "invisible")}>{caption}</p>
    </div>
  );
}
