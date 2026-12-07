"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { logout } from "@/lib/actions/auth";
import {
  HomeIcon,
  UserIcon,
  FileIcon,
  TorriIcon,
  MenuIcon,
  CloseIcon,
  MailIcon,
  MapPinIcon,
  ImageIcon,
  LogOutIcon,
} from "@/components/icons";
import NotificationBell from "@/components/NotificationBell";
import type { UnreadThread } from "@/lib/notifications";

type NavItem = {
  href: string;
  label: string;
  icon: typeof HomeIcon;
};

function useNavItems(isAuthor: boolean): NavItem[] {
  const items: NavItem[] = [
    { href: "/", label: "Home", icon: HomeIcon },
    { href: "/galleries", label: "Galleries", icon: ImageIcon },
    { href: "/map", label: "Map", icon: MapPinIcon },
    { href: "/subscriptions", label: "Subscribe", icon: MailIcon },
    { href: "/about", label: "About", icon: UserIcon },
  ];
  if (isAuthor) {
    items.push({ href: "/admin", label: "Admin", icon: FileIcon });
  }
  return items;
}

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function TopNav({
  isAuthor,
  unreadThreads = [],
}: {
  isAuthor: boolean;
  unreadThreads?: UnreadThread[];
}) {
  const pathname = usePathname();
  const items = useNavItems(isAuthor);
  const [menuOpen, setMenuOpen] = useState(false);

  // React's documented "adjust state during rendering" pattern, not an
  // effect — covers navigation the menu's own links didn't cause closing
  // (e.g. the logo link, browser back/forward): the menu shouldn't stay
  // open once the route it was opened on is no longer current.
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setMenuOpen(false);
  }

  return (
    <header className="sticky top-0 z-10 bg-surface border-b border-line relative">
      <div className="mx-auto max-w-6xl px-4 md:px-6 py-3 flex items-center justify-between">
        <Link
          href="/"
          onClick={() => setMenuOpen(false)}
          className="flex items-center gap-2 font-display font-bold text-xl shrink-0"
        >
          <TorriIcon className="size-6 text-torii" />
          <span className="truncate">Tim goes to Japan</span>
        </Link>
        <div className="flex items-center gap-1">
          <nav className="hidden lg:flex items-center gap-1 text-sm font-bold text-subtle">
            {items.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className={cn(
                  "rounded-lg px-3 py-1.5 transition-colors hover:bg-hover hover:text-brand-dark",
                  isActive(pathname, href) && "text-brand",
                )}
              >
                {label}
              </Link>
            ))}
            <form action={logout}>
              <button
                type="submit"
                className="rounded-lg px-3 py-1.5 transition-colors hover:bg-hover hover:text-brand-dark"
              >
                Log out
              </button>
            </form>
          </nav>
          {isAuthor && <NotificationBell threads={unreadThreads} />}
          <button
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
            className="lg:hidden -mr-2 p-2 rounded-lg text-subtle transition-colors hover:bg-hover hover:text-brand-dark"
          >
            {menuOpen ? (
              <CloseIcon className="size-5" />
            ) : (
              <MenuIcon className="size-5" />
            )}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          className="lg:hidden absolute inset-x-0 top-full border-t border-b border-line bg-surface px-4 py-2 flex flex-col shadow-md"
          aria-label="Primary"
        >
          {items.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setMenuOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm font-bold transition-colors hover:bg-hover",
                isActive(pathname, href) ? "text-brand" : "text-subtle",
              )}
            >
              <Icon className="size-[18px]" />
              {label}
            </Link>
          ))}
          <form action={logout}>
            <button
              type="submit"
              className="w-full flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm font-bold text-subtle transition-colors hover:bg-hover"
            >
              <LogOutIcon className="size-[18px]" />
              Log out
            </button>
          </form>
        </nav>
      )}
    </header>
  );
}
