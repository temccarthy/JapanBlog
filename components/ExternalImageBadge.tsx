import { ExternalIcon } from "@/components/icons";

// Marks an external image (an outside link, not an upload) in the editor —
// the media grid and the photo picker only, never a reader-facing page
// (016-external-images/spec.md §5). Positioned by the caller's tile, which
// must be `relative`.
export default function ExternalImageBadge({
  sourceUrl,
  className = "bottom-1 left-1 size-6",
}: {
  sourceUrl: string | null;
  className?: string;
}) {
  const label = `Outside image${hostOf(sourceUrl)}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`absolute ${className} flex items-center justify-center rounded-full bg-black/55 text-white`}
    >
      <ExternalIcon className="size-3.5" />
    </span>
  );
}

function hostOf(url: string | null): string {
  if (!url) return "";
  try {
    return ` from ${new URL(url).hostname}`;
  } catch {
    return "";
  }
}
