import Skeleton from "@/components/Skeleton";

export default function Loading() {
  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-6 md:py-10">
      <div className="flex items-center justify-between gap-4 mb-5">
        <Skeleton className="h-9 w-40" />
        <Skeleton className="h-9 w-44 rounded-full" />
      </div>

      <ul className="grid grid-cols-2 md:grid-cols-3 gap-3">
        {Array.from({ length: 9 }, (_, i) => (
          <li key={i} className="flex flex-col gap-2">
            <Skeleton className="aspect-square rounded-2xl" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3.5 w-1/3" />
          </li>
        ))}
      </ul>
    </main>
  );
}
