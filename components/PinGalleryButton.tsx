"use client";

import { pinGallery, unpinGallery } from "@/lib/actions/galleries";

// Pin/unpin menu item for a published gallery in the admin list
// (014-pinned-galleries/plan.md §4).
export default function PinGalleryButton({
  postId,
  pinned,
  className,
}: {
  postId: string;
  pinned: boolean;
  className?: string;
}) {
  return (
    <form action={(pinned ? unpinGallery : pinGallery).bind(null, postId)}>
      <button type="submit" className={className}>
        {pinned ? "Unpin gallery" : "Pin gallery"}
      </button>
    </form>
  );
}
