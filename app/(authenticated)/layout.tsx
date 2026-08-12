import type { ReactNode } from "react";
import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { logout } from "@/lib/actions/auth";
import { TopNav, BottomNav } from "@/components/SiteNav";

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

      <div className="flex-1 flex flex-col pb-20 md:pb-0">{children}</div>

      <footer className="border-t border-line px-4 md:px-6 py-6 mb-16 md:mb-0 text-sm text-subtle flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 max-w-4xl w-full mx-auto">
        <p>
          {process.env.AUTHOR_EMAIL} · {process.env.AUTHOR_PHONE_US}
        </p>
        <form action={logout}>
          <button type="submit" className="font-bold text-brand">
            Log out
          </button>
        </form>
      </footer>

      <BottomNav isAuthor={isAuthor} />
    </div>
  );
}
