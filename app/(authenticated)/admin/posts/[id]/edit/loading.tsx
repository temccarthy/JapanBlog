import Skeleton from "@/components/Skeleton";

// Mirrors the edit page: back link, heading + View button, the form
// (title, body with its Write/Preview header, notify checkbox), the Photos
// and Location sections, and the fixed one-row bottom bar.
export default function Loading() {
  return (
    <main className="page-fade-in mx-auto max-w-lg md:max-w-3xl w-full px-4 md:px-6 pt-8 md:pt-12 pb-12">
      <Skeleton className="h-4 w-28 mb-4" />
      <div className="flex items-center justify-between gap-4 mb-6">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-9 w-24 rounded-full" />
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-4 w-10" />
          <Skeleton className="h-[46px] rounded-xl" />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-4 w-28" />
            <div className="flex items-center gap-2">
              <Skeleton className="size-8 rounded-lg" />
              <Skeleton className="h-8 w-[104px] rounded-lg" />
            </div>
          </div>
          <Skeleton className="h-[26rem] rounded-xl" />
        </div>
        <Skeleton className="h-5 w-64" />
      </div>

      <div className="mt-8 pt-6 border-t border-line">
        <Skeleton className="h-6 w-40 mb-4" />
        <div className="grid grid-cols-3 md:grid-cols-5 gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="aspect-square rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-12 rounded-full mt-4" />
      </div>

      <div className="mt-8 pt-6 border-t border-line">
        <Skeleton className="h-6 w-24 mb-4" />
        <Skeleton className="h-[42px] rounded-xl" />
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-lg md:max-w-3xl px-4 md:px-6 py-3 flex items-center gap-2">
          <Skeleton className="h-4 w-28 flex-1 max-w-[7rem]" />
          <div className="flex-1" />
          <Skeleton className="h-9 w-16 rounded-full" />
          <Skeleton className="h-9 w-20 rounded-full" />
        </div>
      </div>
    </main>
  );
}
