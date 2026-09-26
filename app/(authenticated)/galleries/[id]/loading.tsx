import Skeleton from "@/components/Skeleton";

// Mirrors GalleryContent: title + date on the left, Share/Edit on the right,
// then a 2/3/4-column square grid.
export default function Loading() {
  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full">
      <div className="px-4 md:px-6 pb-10">
        <div className="max-w-6xl mx-auto pt-4 md:pt-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-7 md:h-9 w-44" />
              <Skeleton className="h-4 w-24" />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Skeleton className="h-12 w-24 rounded-full" />
              <Skeleton className="h-12 w-12 sm:w-24 rounded-full" />
            </div>
          </div>
        </div>

        <div className="max-w-6xl mx-auto mt-6">
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="aspect-square rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
