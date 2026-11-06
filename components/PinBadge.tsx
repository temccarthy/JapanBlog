import { PinIcon } from "@/components/icons";

// Marks a pinned gallery (014-pinned-galleries). Sits on a card's image, so
// the parent needs to be `relative`.
export default function PinBadge() {
  return (
    <span className="absolute top-2 left-2 inline-flex items-center gap-1 bg-brand text-white text-xs font-bold px-2 py-1 rounded-full shadow">
      <PinIcon className="size-3.5" />
      Pinned
    </span>
  );
}
