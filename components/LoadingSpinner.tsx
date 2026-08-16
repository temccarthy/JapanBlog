// Shared visual for every loading.tsx boundary, so a page transition and a
// route-level data fetch look like the same kind of "wait" everywhere in
// the app rather than each route inventing its own.
export default function LoadingSpinner({ className = "" }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={`flex items-center justify-center py-16 ${className}`}
    >
      <div className="size-8 rounded-full border-[3px] border-brand-tint border-t-brand animate-spin" />
    </div>
  );
}
