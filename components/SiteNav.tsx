"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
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
  SearchIcon,
} from "@/components/icons";
import NotificationBell from "@/components/NotificationBell";
import OverflowMenu from "@/components/OverflowMenu";
import SearchRow from "@/components/SearchRow";
import type { UnreadThread } from "@/lib/notifications";

type NavItem = {
  href: string;
  label: string;
  icon: typeof HomeIcon;
};

// The pages. Admin is not one of them: on desktop it lives in the account
// menu, and the phone menu appends it (see TopNav).
const pageItems: NavItem[] = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/galleries", label: "Galleries", icon: ImageIcon },
  { href: "/map", label: "Map", icon: MapPinIcon },
  { href: "/subscriptions", label: "Subscribe", icon: MailIcon },
  { href: "/about", label: "About", icon: UserIcon },
];
const adminItem: NavItem = { href: "/admin", label: "Edit posts", icon: FileIcon };
const adminSubscriptionsItem: NavItem = {
  href: "/admin/subscriptions",
  label: "Subscriptions",
  icon: MailIcon,
};

const iconButton =
  "p-2 rounded-lg text-subtle transition-colors hover:bg-hover hover:text-brand-dark";
const menuItem =
  "flex w-full items-center gap-2 text-left text-sm font-bold rounded-lg px-3 py-2 transition-colors hover:bg-hover";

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
  const searchParams = useSearchParams();
  const phoneItems = isAuthor ? [...pageItems, adminItem] : pageItems;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // A search only means something on the two lists it filters.
  const onSearchablePage =
    pathname === "/" || pathname === "/galleries" || pathname.startsWith("/galleries/");
  const activeQ = onSearchablePage ? searchParams.get("q")?.trim() || null : null;
  const [searchOpen, setSearchOpen] = useState(Boolean(activeQ));
  // Whether the person opened the row (focus the field) or it opened itself
  // because the page was loaded with a search (leave focus alone).
  const [openedByPress, setOpenedByPress] = useState(false);

  // React's documented "adjust state during rendering" pattern, not an
  // effect. Covers navigation the menu's own links didn't cause (the logo,
  // browser back/forward): the menu shouldn't stay open once its route is
  // gone, and the search row follows the URL: open while a search is
  // active, closed again when you leave the lists with nothing typed.
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setMenuOpen(false);
    if (!activeQ) setSearchOpen(false);
  }
  const [hadQ, setHadQ] = useState(Boolean(activeQ));
  if (Boolean(activeQ) !== hadQ) {
    setHadQ(Boolean(activeQ));
    if (activeQ) setSearchOpen(true);
  }

  // Phone menu: closes on a tap outside it or Escape (critique F14; the X
  // alone used to be the only way). Escape hands focus back to the menu
  // button; an outside tap doesn't steal it from whatever was tapped.
  useEffect(() => {
    if (!menuOpen) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || menuButtonRef.current?.contains(target)) return;
      setMenuOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  function toggleSearch() {
    if (activeQ) {
      // A search in progress keeps its row open; the button just returns you
      // to the field.
      document.getElementById("site-search")?.querySelector("input")?.focus();
      return;
    }
    setMenuOpen(false);
    setOpenedByPress(!searchOpen);
    setSearchOpen((open) => !open);
  }

  return (
    <header className="sticky top-0 z-10 bg-surface border-b border-line relative">
      <div className="mx-auto max-w-6xl px-4 md:px-6 py-3 flex items-center justify-between">
        <Link
          href="/"
          onClick={() => setMenuOpen(false)}
          className="flex items-center gap-2 font-display font-semibold text-xl min-w-0"
        >
          <TorriIcon className="size-6 shrink-0 text-torii" />
          <span className="truncate">Tim goes to Japan</span>
        </Link>
        <div className="flex items-center gap-1 shrink-0">
          <nav
            aria-label="Pages"
            className="hidden lg:flex items-center gap-1 text-sm font-bold text-subtle"
          >
            {pageItems.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(pathname, href) ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-1.5 transition-colors hover:bg-hover hover:text-brand-dark",
                  isActive(pathname, href) && "text-brand",
                )}
              >
                {label}
              </Link>
            ))}
          </nav>
          <button
            type="button"
            aria-label="Search"
            aria-expanded={searchOpen}
            aria-controls="site-search"
            onClick={toggleSearch}
            className={cn(iconButton, searchOpen && "text-brand")}
          >
            <SearchIcon className="size-5" />
          </button>
          {isAuthor && <NotificationBell threads={unreadThreads} />}
          <div className="hidden lg:block">
            <OverflowMenu
              label="Account"
              icon={<UserIcon className="size-5" />}
              triggerClassName={iconButton}
            >
              {isAuthor &&
                [adminItem, adminSubscriptionsItem].map(
                  ({ href, label, icon: Icon }) => (
                    <Link key={href} href={href} role="menuitem" className={menuItem}>
                      <Icon className="size-[18px]" />
                      {label}
                    </Link>
                  ),
                )}
              <form action={logout}>
                <button type="submit" role="menuitem" className={menuItem}>
                  <LogOutIcon className="size-[18px]" />
                  Log out
                </button>
              </form>
            </OverflowMenu>
          </div>
          <button
            ref={menuButtonRef}
            type="button"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() => {
              setSearchOpen((open) => (activeQ ? open : false));
              setMenuOpen((open) => !open);
            }}
            className={cn(iconButton, "lg:hidden -mr-2")}
          >
            {menuOpen ? (
              <CloseIcon className="size-5" />
            ) : (
              <MenuIcon className="size-5" />
            )}
          </button>
        </div>
      </div>

      {searchOpen && (
        <div id="site-search">
          <SearchRow
            q={activeQ}
            autoFocus={openedByPress}
            onClose={() => {
              setSearchOpen(false);
            }}
          />
        </div>
      )}

      {menuOpen && (
        <nav
          ref={menuRef}
          className="lg:hidden absolute inset-x-0 top-full border-t border-b border-line bg-surface px-4 py-2 flex flex-col shadow-md"
          aria-label="Primary"
        >
          {phoneItems.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setMenuOpen(false)}
              aria-current={isActive(pathname, href) ? "page" : undefined}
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
