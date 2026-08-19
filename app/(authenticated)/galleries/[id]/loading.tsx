import Skeleton from "@/components/Skeleton";

export default function Loading() {
  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6">
      <div className="max-w-2xl mx-auto pt-4 md:pt-6">
        <Skeleton className="h-7 w-2/3 mb-2" />
        <Skeleton className="h-4 w-1/4" />
      </div>

      <div className="max-w-6xl mx-auto mt-6">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="aspect-square rounded-2xl" />
          ))}
        </div>
      </div>
    </main>
  );
}
