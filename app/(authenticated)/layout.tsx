import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { logout } from "@/lib/actions/auth";
import { TopNav, BottomNav } from "@/components/SiteNav";
import { MailIcon } from "@/components/icons";

// Applies to every page in this route group (Metadata merges down the
// tree) — the whole site stays out of search indexes, not just /login.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// Contact info + logout render here, not on /login — this is the
// "authenticated route group" plan.md §6 describes: visible on every page
// a signed-in reader or author sees, kept out of view of the one publicly
// reachable page and any unauthenticated scraper.
export default async function AuthenticatedLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getSession();
  const isAuthor = session.role === "author";

  return (
    <div className="flex flex-col flex-1">
      <TopNav isAuthor={isAuthor} />

      <div className="flex-1 flex flex-col pb-20 md:pb-16">{children}</div>

      {/* Fixed on desktop (no bottom nav there to keep Log out reachable
          without scrolling) — stays in normal flow on mobile, above the
          fixed BottomNav. */}
      <footer className="border-t border-line bg-white text-sm text-subtle md:fixed md:bottom-0 md:inset-x-0 md:z-10">
        {/* Both links stay grouped on the left, even stacked side by side
            on mobile — never spread to the right edge there, where the
            floating New post button lives (sm:justify-between reclaims the
            spread-apart layout once there's a fixed footer and no FAB in
            the way). */}
        <div className="px-4 md:px-6 py-4 flex flex-row items-center justify-start sm:justify-between gap-4 max-w-6xl w-full mx-auto mb-16 md:mb-0">
          <Link
            href="/about"
            className="inline-flex items-center gap-1.5 font-bold text-brand rounded-lg px-2 py-1 -mx-2 transition-colors hover:bg-hover hover:text-brand-dark"
          >
            <MailIcon className="size-4" />
            Contact me
          </Link>
          <form action={logout}>
            <button
              type="submit"
              className="font-bold text-brand rounded-lg px-2 py-1 -mx-2 transition-colors hover:bg-hover hover:text-brand-dark"
            >
              Log out
            </button>
          </form>
        </div>
      </footer>

      <BottomNav isAuthor={isAuthor} />
    </div>
  );
}
