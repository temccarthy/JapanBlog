import { ImageIcon } from "@/components/icons";

const sizeClasses = {
  md: "bottom-2 right-2 gap-1 text-xs px-2 py-1",
  sm: "bottom-1 right-1 gap-0.5 text-[10px] px-1.5 py-0.5",
};
const iconSizeClasses = {
  md: "size-3.5",
  sm: "size-2.5",
};

// Kept the ImageIcon deliberately (not swapped per media type) — this
// counts everything in a post's media list as one number, not a per-type
// breakdown (012-video-support/spec.md §5, plan.md §6).
export default function MediaCountBadge({
  count,
  size = "md",
}: {
  count: number;
  size?: "md" | "sm";
}) {
  if (count === 0) return null;
  return (
    <span
      className={`absolute inline-flex items-center bg-black/60 text-white font-bold rounded-full ${sizeClasses[size]}`}
    >
      <ImageIcon className={iconSizeClasses[size]} />
      {count}
    </span>
  );
}
