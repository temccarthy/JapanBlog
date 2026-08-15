"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import SwipeableStage, { type SwipeableStageHandle } from "@/components/SwipeableStage";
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
  const stageRef = useRef<SwipeableStageHandle>(null);

  const canNavigate = photos.length > 1;

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") stageRef.current?.slideTo(-1);
      if (e.key === "ArrowRight") stageRef.current?.slideTo(1);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleZoom(e: React.MouseEvent<HTMLDivElement>) {
    if (!zoomed) {
      const rect = e.currentTarget.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 100;
      const y = ((e.clientY - rect.top) / rect.height) * 100;
      setOrigin(`${x}% ${y}%`);
    }
    setZoomed((z) => !z);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/95 flex flex-col">
      {canNavigate && (
        <div className="flex items-center justify-center px-4 py-3 shrink-0">
          <p className="text-white/80 text-sm font-semibold tabular-nums">
            {index + 1} / {photos.length}
          </p>
        </div>
      )}

      <SwipeableStage
        className="relative flex-1"
        index={index}
        count={photos.length}
        onIndexChange={(i) => {
          setZoomed(false);
          setIndex(i);
        }}
        navEnabled={canNavigate}
        dragEnabled={canNavigate && !zoomed}
        ref={stageRef}
        renderSlide={(i) => {
          const isActive = i === index;
          return (
            <div
              className="relative size-full"
              style={{ cursor: isActive && zoomed ? "zoom-out" : "zoom-in" }}
              onClick={isActive ? toggleZoom : undefined}
            >
              <div
                className="absolute inset-0 transition-transform duration-300 ease-out"
                style={{
                  transform: isActive && zoomed ? `scale(${ZOOM_SCALE})` : "scale(1)",
                  transformOrigin: isActive ? origin : "50% 50%",
                }}
              >
                <Image
                  src={photos[i].blobUrl}
                  alt=""
                  fill
                  sizes="100vw"
                  className="object-contain"
                  unoptimized
                />
              </div>
            </div>
          );
        }}
      />

      {canNavigate && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              stageRef.current?.slideTo(-1);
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
              stageRef.current?.slideTo(1);
            }}
            aria-label="Next photo"
            className="absolute right-2 md:right-4 top-1/2 -translate-y-1/2 size-11 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white flex items-center justify-center"
          >
            <ChevronRightIcon className="size-5" />
          </button>
        </>
      )}

      {/* Bottom, not a top corner, and labeled, not just an icon: a
          reachable-by-thumb, self-explanatory close button beats a small X
          a reader has to notice and stretch for — the goal is a reader
          unfamiliar with photo viewers still finds their way out
          immediately. safe-area-inset-bottom keeps it clear of iOS's home
          indicator. */}
      <div
        className="shrink-0 px-4 pt-3 flex justify-center"
        style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
      >
        <button
          type="button"
          onClick={onClose}
          className="w-full max-w-xs flex items-center justify-center gap-2 rounded-full bg-white/10 hover:bg-white/20 transition-colors text-white font-semibold py-3"
        >
          <CloseIcon className="size-5" />
          Close
        </button>
      </div>
    </div>
  );
}
