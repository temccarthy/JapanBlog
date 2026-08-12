"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
} from "@/components/icons";

const ZOOM_SCALE = 2.5;

export default function PhotoLightbox({
  photos,
  initialIndex,
  onClose,
}: {
  photos: { id: string; blobUrl: string }[];
  initialIndex: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(initialIndex);
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const touchStartX = useRef<number | null>(null);

  const canNavigate = photos.length > 1;

  function go(delta: number) {
    setZoomed(false);
    setIndex((current) => (current + delta + photos.length) % photos.length);
  }

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && canNavigate) go(-1);
      if (e.key === "ArrowRight" && canNavigate) go(1);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canNavigate]);

  function toggleZoom(e: React.MouseEvent<HTMLDivElement>) {
    if (!zoomed) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      setOrigin(`${x}% ${y}%`);
    }
    setZoomed((z) => !z);
  }

  function onTouchStart(e: React.TouchEvent) {
    if (zoomed) return;
    touchStartX.current = e.touches[0].clientX;
  }

  function onTouchEnd(e: React.TouchEvent) {
    if (zoomed || touchStartX.current === null) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 40) return;
    go(delta > 0 ? -1 : 1);
  }

  const photo = photos[index];

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 flex flex-col"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className="flex items-center justify-between px-4 py-3 shrink-0">
        {canNavigate ? (
          <p className="text-white/80 text-sm font-semibold tabular-nums">
            {index + 1} / {photos.length}
          </p>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="size-10 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white flex items-center justify-center"
        >
          <CloseIcon className="size-5" />
        </button>
      </div>

      <div
        className="relative flex-1 overflow-hidden cursor-zoom-in"
        style={zoomed ? { cursor: "zoom-out" } : undefined}
        onClick={toggleZoom}
      >
        <div
          className="absolute inset-0 transition-transform duration-300 ease-out"
          style={{
            transform: zoomed ? `scale(${ZOOM_SCALE})` : "scale(1)",
            transformOrigin: origin,
          }}
        >
          <Image
            src={photo.blobUrl}
            alt=""
            fill
            sizes="100vw"
            className="object-contain"
            unoptimized
          />
        </div>
      </div>

      {canNavigate && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              go(-1);
            }}
            aria-label="Previous photo"
            className="absolute left-2 md:left-4 top-1/2 -translate-y-1/2 size-11 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white flex items-center justify-center"
          >
            <ChevronLeftIcon className="size-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              go(1);
            }}
            aria-label="Next photo"
            className="absolute right-2 md:right-4 top-1/2 -translate-y-1/2 size-11 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white flex items-center justify-center"
          >
            <ChevronRightIcon className="size-5" />
          </button>
        </>
      )}

      <p className="text-center text-white/50 text-xs font-semibold py-3 shrink-0">
        Tap the photo to zoom in
      </p>
    </div>
  );
}
