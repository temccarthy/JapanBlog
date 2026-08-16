import Skeleton from "@/components/Skeleton";

export default function Loading() {
  return (
    <main className="page-fade-in mx-auto max-w-lg md:max-w-3xl w-full px-4 md:px-6 py-8 md:py-12">
      <div className="flex items-center justify-between gap-4 mb-6">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-9 w-24 rounded-full" />
      </div>

      <div className="flex flex-col gap-4">
        <Skeleton className="h-11 rounded-xl" />
        <Skeleton className="h-56 rounded-xl" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-10 w-20 rounded-full" />
          <Skeleton className="h-10 w-24 rounded-full" />
        </div>

        <div className="grid grid-cols-3 md:grid-cols-5 gap-2 mt-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="aspect-square rounded-xl" />
          ))}
        </div>
      </div>
    </main>
  );
}
