"use client";

import dynamic from "next/dynamic";

// ssr: false requires a Client Component boundary — app/(authenticated)/
// map/page.tsx is a Server Component, so that option has to live here
// rather than at the page's own import site (see MapView.tsx's comment
// on why maplibre-gl can't be loaded on the server at all).
const MapView = dynamic(() => import("@/components/MapView"), { ssr: false });

export default MapView;
