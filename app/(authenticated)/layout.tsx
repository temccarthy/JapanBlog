import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { logout } from "@/lib/actions/auth";
import { TopNav } from "@/components/SiteNav";
import { MailIcon } from "@/components/icons";
import { getUnreadCommentThreads } from "@/lib/notifications";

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
  const unreadThreads = isAuthor ? await getUnreadCommentThreads() : [];

  return (
    <div className="flex flex-col flex-1">
      <TopNav isAuthor={isAuthor} unreadThreads={unreadThreads} />

      <div className="flex-1 flex flex-col">
        {children}
      </div>

      {/* sticky, not fixed — a `fixed` footer sits in its own layer
          positioned against the layout viewport, which iOS Safari doesn't
          reliably keep pinned to the *visual* viewport while the
          on-screen keyboard is open and the page is scrolled (it visibly
          drifts to mid-screen). `sticky` stays part of normal flow, so it
          tracks the real bottom of the (correctly keyboard-aware)
          scrollable area instead — and since it now takes up real space
          at the end of the column, the content wrapper above no longer
          needs a bottom-padding hack to keep it from being covered. */}
      <footer className="border-t border-line bg-white text-sm text-subtle sticky bottom-0 z-10 pb-[env(safe-area-inset-bottom)]">
        <div className="px-4 md:px-6 py-4 flex flex-row items-center justify-between gap-4 max-w-6xl w-full mx-auto">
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
    </div>
  );
}
