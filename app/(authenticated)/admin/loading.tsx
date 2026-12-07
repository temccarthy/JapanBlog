import Skeleton from "@/components/Skeleton";

export default function Loading() {
  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
        <Skeleton className="h-8 w-24" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-12 w-40 rounded-full" />
          <Skeleton className="h-12 w-32 rounded-full" />
        </div>
      </div>

      {/* Posts / Galleries toggle */}
      <Skeleton className="h-[42px] w-44 rounded-lg mb-5" />

      {/* Full width on phones, capped from sm up, like the real tiles. */}
      <div className="grid grid-cols-2 gap-3 mb-6 sm:max-w-xs">
        <Skeleton className="h-[78px] rounded-2xl" />
        <Skeleton className="h-[78px] rounded-2xl" />
      </div>

      <ul className="flex flex-col bg-surface border border-line rounded-2xl overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => (
          <li
            key={i}
            className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 px-4 py-3.5 border-b border-line last:border-b-0"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Skeleton className="size-9 rounded-lg shrink-0" />
              <div className="min-w-0 flex flex-col gap-1.5">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3.5 w-32" />
              </div>
            </div>
            {/* Actions sit under the title on phones, at the end from sm up. */}
            <div className="flex items-center justify-end gap-2 shrink-0">
              <Skeleton className="h-9 w-20 rounded-full" />
              <Skeleton className="h-9 w-24 rounded-full" />
              <Skeleton className="size-9 rounded-lg" />
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
