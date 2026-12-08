import { TorriIcon } from "@/components/icons";

// The quiet end of a post: a hairline either side of the torii. Purely
// decorative, so it's hidden from assistive tech.
export default function SignOff({ className }: { className?: string }) {
  return (
    <div aria-hidden className={`flex items-center gap-4 text-torii ${className ?? ""}`}>
      <span className="h-px flex-1 bg-line" />
      <TorriIcon className="size-5" />
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}
