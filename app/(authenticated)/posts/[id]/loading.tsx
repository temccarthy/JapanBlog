import Skeleton from "@/components/Skeleton";

// Mirrors PostContent: carousel with the title overlaid at its bottom-left,
// then (below lg) one row of date/location + Share/Edit, or (lg+) the three
// column layout with the date/Share/Edit column on the right.
export default function Loading() {
  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full">
      <div className="p-4 md:p-6">
        <div className="relative h-64 md:h-96 rounded-2xl overflow-hidden">
          <Skeleton className="absolute inset-0" />
          <div className="absolute inset-x-0 bottom-0 p-5 md:p-8 flex flex-col gap-2">
            <div className="animate-pulse rounded-lg bg-white/60 h-6 md:h-8 w-2/3" />
            <div className="animate-pulse rounded-lg bg-white/60 h-6 w-1/3 md:hidden" />
          </div>
        </div>
      </div>

      <div className="px-4 md:px-6 pb-10 lg:grid lg:grid-cols-[12rem_1fr_12rem] lg:gap-6">
        <div className="hidden lg:flex lg:flex-col lg:gap-1.5 lg:pt-1">
          <Skeleton className="h-3.5 w-16" />
          <Skeleton className="h-4 w-32" />
        </div>

        <div className="max-w-2xl mx-auto lg:mx-0 lg:w-full">
          <div className="lg:hidden mb-4 flex items-start justify-between gap-2">
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-36" />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Skeleton className="h-12 w-24 rounded-full" />
              <Skeleton className="h-12 w-12 sm:w-24 rounded-full" />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>

        <div className="hidden lg:flex lg:flex-col lg:gap-2 lg:pt-1">
          <Skeleton className="h-4 w-24 mx-auto mb-1" />
          <Skeleton className="h-12 rounded-full" />
          <Skeleton className="h-12 rounded-full" />
        </div>
      </div>
    </main>
  );
}
