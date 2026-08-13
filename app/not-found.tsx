import Link from "next/link";
import { buttonClasses } from "@/components/Button";
import { HomeIcon } from "@/components/icons";

// The app-root boundary for every notFound() call with no closer
// not-found.tsx of its own — without this file, Next falls back to its
// bare built-in 404, unstyled and outside any of the site's chrome.
export default function NotFound() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center px-4 py-16 text-center">
      <p className="text-7xl font-extrabold text-brand mb-2">404</p>
      <h1 className="text-xl font-extrabold mb-2">Page not found</h1>
      <p className="text-subtle mb-6 max-w-sm">
        This page doesn&apos;t exist, or the link may be out of date.
      </p>
      <Link href="/" className={buttonClasses()}>
        <HomeIcon className="size-[18px]" />
        Go home
      </Link>
    </main>
  );
}
