"use client";

import type { ReactNode } from "react";

// The one bit of client interactivity a photo-link (lib/sanitize.tsx's
// PhotoLink) needs: opening the lightbox on click/Enter. A single
// delegated listener here, rather than an onClick on each link, is what
// lets SanitizedMarkdown stay a plain Server Component — the already-
// sanitized tree it produces is passed in as `children` and rendered
// as-is; this wrapper only ever inspects *events*, never the raw markdown
// that produced them.
export default function PhotoLinkBridge({
  onPhotoLinkClick,
  children,
}: {
  onPhotoLinkClick: (index: number) => void;
  children: ReactNode;
}) {
  function handleActivate(e: React.SyntheticEvent) {
    const marker = (e.target as HTMLElement).closest<HTMLElement>("[data-photo-index]");
    if (!marker) return;
    const index = Number(marker.dataset.photoIndex);
    if (Number.isNaN(index)) return;
    onPhotoLinkClick(index);
  }

  return (
    // data-photo-link-bridge: globals.css hides the hover preview inside
    // this on touch screens, where tapping opens the full-screen viewer
    // and the preview would otherwise stay stuck on after closing it.
    <div
      data-photo-link-bridge
      onClick={handleActivate}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          if ((e.target as HTMLElement).closest("[data-photo-index]")) {
            e.preventDefault();
          }
          handleActivate(e);
        }
      }}
    >
      {children}
    </div>
  );
}
