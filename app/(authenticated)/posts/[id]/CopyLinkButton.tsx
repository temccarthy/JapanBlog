"use client";

import { useState } from "react";
import Button from "@/components/Button";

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
    <Button type="button" variant="ghost" onClick={handleClick}>
      {status === "copied"
        ? "Copied!"
        : status === "error"
          ? "Couldn't copy"
          : "Copy link"}
    </Button>
  );
}
