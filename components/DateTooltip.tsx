"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { formatDateTimeJapan } from "@/lib/format-date";

const TOUCH_CLOSE_MS = 3000;

// A date that shows its full Japan-time timestamp in a small tooltip on
// hover, keyboard focus, or tap (specs/022). A browser `title` never shows on
// a phone, so this is the one control for every non-link date. Don't use it
// inside a link: a tap here is swallowed (stopPropagation) so a date never
// navigates, which would make a card's link dead under the date.
//
// Mouse: hover opens/closes. Keyboard: focus opens, blur closes. Touch: a tap
// toggles, and a tap elsewhere, Escape or ~3s closes it. The focus a tap
// causes is ignored so it can't fight the tap's own toggle.
export default function DateTooltip({
  date,
  children,
  className,
  align = "left",
}: {
  date: Date;
  children: ReactNode;
  className?: string;
  // Which edge of the date the tooltip prefers to line up with. If that
  // would run off the screen (a reply's date wraps to the left on a phone,
  // sits at the right on desktop) it flips to the other edge when it opens.
  align?: "left" | "center" | "right";
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);
  const pointerTypeRef = useRef("mouse");
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const [flip, setFlip] = useState<"left" | "right" | null>(null);
  const tooltipId = useId();

  function close() {
    setOpen(false);
    setFlip(null);
  }

  function clearTimer() {
    clearTimeout(closeTimerRef.current);
  }

  useLayoutEffect(() => {
    if (!open) return;
    const r = tooltipRef.current?.getBoundingClientRect();
    if (!r) return;
    const margin = 8;
    if (r.left < margin) setFlip("left");
    else if (r.right > window.innerWidth - margin) setFlip("right");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) close();
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") close();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  useEffect(() => clearTimer, []);

  const shown = flip ?? align;

  return (
    <span ref={rootRef} className={cn("relative inline-block", className)}>
      <time
        dateTime={date.toISOString()}
        tabIndex={0}
        aria-describedby={tooltipId}
        suppressHydrationWarning
        className="cursor-default rounded-sm"
        onPointerDown={(e) => {
          pointerTypeRef.current = e.pointerType;
        }}
        onPointerEnter={(e) => {
          if (e.pointerType !== "touch") setOpen(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== "touch") close();
        }}
        onFocus={() => {
          if (pointerTypeRef.current !== "touch") setOpen(true);
        }}
        onBlur={() => {
          clearTimer();
          close();
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (pointerTypeRef.current !== "touch") return;
          clearTimer();
          if (open) {
            close();
          } else {
            setOpen(true);
            closeTimerRef.current = setTimeout(() => close(), TOUCH_CLOSE_MS);
          }
        }}
      >
        {children}
      </time>
      <span
        ref={tooltipRef}
        id={tooltipId}
        role="tooltip"
        className={cn(
          "absolute top-full z-20 mt-1 whitespace-nowrap rounded-lg border-2 border-line bg-surface px-2 py-1 text-sm font-normal text-ink shadow-md pointer-events-none",
          shown === "left" && "left-0",
          shown === "right" && "right-0",
          shown === "center" && "left-1/2 -translate-x-1/2",
          !open && "hidden",
        )}
      >
        {formatDateTimeJapan(date)}
      </span>
    </span>
  );
}
