import Skeleton from "@/components/Skeleton";

// This file doubles as the home timeline's own loading state (the "/"
// page lives directly in this segment, so there's no more specific place
// for it) AND the fallback for any nested route that doesn't define its
// own loading.tsx — every other route under (authenticated) that wants a
// generic spinner instead of this timeline shape has to opt out with its
// own loading.tsx (see about/, subscriptions/, admin/subscriptions/).
export default function Loading() {
  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      <div className="grid gap-4 lg:gap-8 lg:items-center lg:grid-cols-[57fr_43fr] mb-10 md:mb-12">
        <Skeleton className="aspect-[3/2] rounded-2xl" />
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-3.5 w-1/3" />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 mb-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-9 w-44 rounded-full" />
      </div>

      <ul className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {Array.from({ length: 6 }, (_, i) => (
          <li
            key={i}
            className="flex gap-3 items-center bg-surface border border-line rounded-2xl p-2.5"
          >
            <Skeleton className="size-[60px] rounded-xl shrink-0" />
            <div className="min-w-0 flex-1 flex flex-col gap-1.5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3.5 w-1/4" />
              <Skeleton className="h-3.5 w-1/2" />
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
