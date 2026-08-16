import LoadingSpinner from "@/components/LoadingSpinner";

// Opts out of admin/loading.tsx's post-list skeleton — this page's list
// shape is different enough (and low-traffic enough) that a plain spinner
// is a better trade than building it a bespoke skeleton too.
export default function Loading() {
  return <LoadingSpinner />;
}
