"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

// Input types that don't bring up iOS's on-screen keyboard — no reason to
// touch the footer's positioning for a checkbox or a plain button.
const NON_TEXT_INPUT_TYPES = new Set([
  "checkbox",
  "radio",
  "button",
  "submit",
  "reset",
  "file",
  "range",
  "color",
]);

function isTextEntryElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) {
    return !NON_TEXT_INPUT_TYPES.has(target.type);
  }
  return target.isContentEditable;
}

// The site footer (app/(authenticated)/layout.tsx) is normally `sticky
// bottom-0` — pinned to the viewport bottom while scrolling, without the
// worse "detaches from the visual viewport" glitch `fixed` has on iOS
// Safari once the on-screen keyboard is open. But sticky isn't fully
// immune to that same iOS bug either: once the keyboard is actually up
// and the page is scrolled, ANY non-static position can end up painted
// against the stale layout viewport and visibly float mid-screen instead
// of tracking the real bottom.
//
// Static positioning has no viewport-relative math to get wrong, so this
// drops the footer back to plain document flow for exactly as long as a
// text field is focused on a touchscreen — restoring `sticky` the moment
// focus leaves. The footer never unmounts (just repositions), so there's
// no layout jump or lost Log-out-form state, and desktop mouse users
// (no on-screen keyboard to make room for) are untouched by the
// coarse-pointer check.
export default function FooterKeyboardGuard({
  children,
  className,
}: {
  children: ReactNode;
  className: string;
}) {
  const [keyboardLikelyOpen, setKeyboardLikelyOpen] = useState(false);

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;

    function onFocusIn(e: FocusEvent) {
      if (isTextEntryElement(e.target)) setKeyboardLikelyOpen(true);
    }
    function onFocusOut(e: FocusEvent) {
      if (isTextEntryElement(e.target)) setKeyboardLikelyOpen(false);
    }
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  return (
    <footer
      className={cn(className, keyboardLikelyOpen ? "static" : "sticky bottom-0")}
    >
      {children}
    </footer>
  );
}
