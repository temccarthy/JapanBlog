import LoadingSpinner from "@/components/LoadingSpinner";

// Opts out of the timeline-shaped skeleton at the (authenticated) root —
// this page's own layout doesn't get a bespoke skeleton (low-traffic,
// mostly static), so it falls back to the plain spinner instead of
// inheriting the wrong shape.
export default function Loading() {
  return <LoadingSpinner />;
}
