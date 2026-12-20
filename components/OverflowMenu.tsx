"use client";

import { cn } from "@/lib/cn";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

// A "⋯" button that opens a small popover of secondary actions, for things
// (like Delete) that shouldn't sit next to primary buttons at the same
// weight. Closes on an outside click, Escape (focus goes back to the button)
// or navigation. `icon` and `triggerClassName` (replacing the default button style) let the top bar's account
// menu, and a post's "Multiple locations" list on phones, reuse this
// behaviour with their own button. `align="left"` opens the popover from
// the button's left edge, for a trigger on the left of the screen.
export default function OverflowMenu({
  label,
  children,
  openUp = false,
  align = "right",
  icon,
  triggerClassName,
}: {
  label: string;
  children: ReactNode;
  // For a menu anchored near the bottom of the screen (e.g. a fixed bar).
  openUp?: boolean;
  align?: "left" | "right";
  icon?: ReactNode;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Adjust-state-during-render, as elsewhere: a navigation the menu's own
  // items caused (a link in it) shouldn't leave it open on the next page.
  const pathname = usePathname();
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: PointerEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={
          triggerClassName ??
          "size-9 rounded-lg text-subtle text-lg font-bold leading-none transition-colors hover:bg-hover hover:text-ink"
        }
      >
        {icon ?? "⋯"}
      </button>
      {open && (
        <div
          role="menu"
          // Close once an item is chosen. Deferred so a menu item that
          // submits a form (Delete) submits before the popover unmounts
          // (021-test-emails/plan.md §5).
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('[role="menuitem"]')) {
              setTimeout(() => setOpen(false), 0);
            }
          }}
          className={cn(
            "absolute z-10 min-w-[9rem] rounded-xl border-2 border-line bg-surface p-1 shadow-md",
            align === "left" ? "left-0" : "right-0",
            openUp ? "bottom-full mb-1" : "top-full mt-1",
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}
