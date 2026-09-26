"use client";

import { useEffect, useState } from "react";

// Input types that don't bring up iOS's on-screen keyboard.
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

// True while a text field is focused on a touchscreen, i.e. the on-screen
// keyboard is probably up. iOS Safari can paint a `fixed`/`sticky` bar
// against a stale layout viewport in that state, so it floats mid-screen
// instead of tracking the real bottom. Callers drop such a bar back to
// normal flow for as long as this is true. Always false with a mouse.
export function useKeyboardLikelyOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;

    function onFocusIn(e: FocusEvent) {
      if (isTextEntryElement(e.target)) setOpen(true);
    }
    function onFocusOut(e: FocusEvent) {
      if (isTextEntryElement(e.target)) setOpen(false);
    }
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  return open;
}
