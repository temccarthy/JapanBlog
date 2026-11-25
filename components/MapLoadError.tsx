import Button from "@/components/Button";
import { cn } from "@/lib/cn";

// Covers a map whose base layer failed to load (see lib/map-load-failure.ts)
// so readers get a plain-English reason instead of a blank box. The parent
// must be `relative`; className matches the map's own border radius.
// Without onRetry (the non-interactive mini map, which sits inside a
// link), it's only a message.
export default function MapLoadError({
  onRetry,
  className,
}: {
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "absolute inset-0 flex flex-col items-center justify-center gap-3 border-2 border-line bg-shell p-4 text-center",
        className,
      )}
    >
      <p className="text-sm text-subtle">
        {onRetry ? "The map couldn't load. Check your connection and try again." : "Map unavailable"}
      </p>
      {onRetry && (
        <Button type="button" size="sm" variant="ghost" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
