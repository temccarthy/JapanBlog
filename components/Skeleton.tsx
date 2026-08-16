import { cn } from "@/lib/cn";

// Bare pulsing block — loading.tsx files compose these into a rough
// silhouette of each route's real layout, so the swap from skeleton to
// content doesn't jump sizes/positions the way a centered spinner does.
export default function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-line", className)} />;
}
