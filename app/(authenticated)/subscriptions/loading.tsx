import LoadingSpinner from "@/components/LoadingSpinner";

// See about/loading.tsx — opts out of the timeline skeleton at the
// (authenticated) root in favor of the plain spinner.
export default function Loading() {
  return <LoadingSpinner />;
}
