import Skeleton from "@/components/Skeleton";

export default function Loading() {
  return (
    <main className="page-fade-in mx-auto max-w-6xl w-full px-4 md:px-6 py-8 md:py-12">
      <Skeleton className="h-8 w-24 mb-1" />
      <Skeleton className="h-4 w-72 mb-6" />
      <Skeleton className="h-[70vh] min-h-[24rem] w-full rounded-2xl" />
    </main>
  );
}
