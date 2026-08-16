import Skeleton from "@/components/Skeleton";

export default function Loading() {
  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
        <Skeleton className="h-8 w-24" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-32 rounded-full" />
          <Skeleton className="h-9 w-28 rounded-full" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 mb-6 max-w-xs">
        <Skeleton className="h-[70px] rounded-2xl" />
        <Skeleton className="h-[70px] rounded-2xl" />
      </div>

      <ul className="flex flex-col bg-white border border-line rounded-2xl overflow-hidden">
        {Array.from({ length: 6 }, (_, i) => (
          <li
            key={i}
            className="flex items-center gap-3 px-4 py-3.5 border-b border-line last:border-b-0"
          >
            <Skeleton className="size-9 rounded-lg shrink-0" />
            <div className="min-w-0 flex-1 flex flex-col gap-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3.5 w-1/4" />
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
