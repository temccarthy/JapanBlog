"use client";

import { useState } from "react";

export default function CopyLinkButton() {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  async function handleClick() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setStatus("copied");
    } catch {
      setStatus("error");
    }
    setTimeout(() => setStatus("idle"), 2000);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="border rounded px-3 py-2 text-sm font-medium"
    >
      {status === "copied"
        ? "Copied!"
        : status === "error"
          ? "Couldn't copy"
          : "Copy link"}
    </button>
  );
}
