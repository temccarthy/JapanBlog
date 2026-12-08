import type { ReactNode } from "react";
import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { TopNav } from "@/components/SiteNav";
import { getUnreadCommentThreads } from "@/lib/notifications";

// Applies to every page in this route group (Metadata merges down the
// tree) — the whole site stays out of search indexes, not just /login.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// Contact info renders here (logout lives in the nav), not on /login — this is the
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
  const unreadThreads = isAuthor ? await getUnreadCommentThreads() : [];

  return (
    <div className="flex flex-col flex-1">
      <TopNav isAuthor={isAuthor} unreadThreads={unreadThreads} />

      {/* No footer: content clears the iPhone home bar itself. */}
      <div className="flex-1 flex flex-col pb-[env(safe-area-inset-bottom)]">
        {children}
      </div>

    </div>
  );
}
