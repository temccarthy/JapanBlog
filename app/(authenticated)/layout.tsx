import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { logout } from "@/lib/actions/auth";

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

  return (
    <div className="flex flex-col flex-1">
      <header className="border-b px-4 py-3 flex items-center gap-4 text-sm">
        <Link href="/" className="font-medium">
          Japan Trip Blog
        </Link>
        <Link href="/about">About</Link>
        {session.role === "author" && <Link href="/admin">Admin</Link>}
      </header>

      <div className="flex-1 flex flex-col">{children}</div>

      <footer className="border-t px-4 py-6 mt-12 text-sm text-gray-600 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <p>
          {process.env.AUTHOR_EMAIL} · {process.env.AUTHOR_PHONE_US}
        </p>
        <form action={logout}>
          <button type="submit" className="underline">
            Log out
          </button>
        </form>
      </footer>
    </div>
  );
}
