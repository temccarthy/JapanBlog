"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon, UserIcon, FileIcon, TorriIcon } from "@/components/icons";

type NavItem = {
  href: string;
  label: string;
  icon: typeof HomeIcon;
};

function useNavItems(isAuthor: boolean): NavItem[] {
  const items: NavItem[] = [
    { href: "/", label: "Home", icon: HomeIcon },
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

export function TopNav({ isAuthor }: { isAuthor: boolean }) {
  const pathname = usePathname();
  const items = useNavItems(isAuthor);

  return (
    <header className="sticky top-0 z-10 bg-white border-b border-line">
      <div className="mx-auto max-w-6xl px-4 md:px-6 py-3 flex items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2 font-extrabold text-lg shrink-0 rounded-lg px-2 py-1 -mx-2 transition-colors hover:bg-hover"
        >
          <TorriIcon className="size-6 text-brand" />
          <span className="truncate">Tim goes to Japan</span>
        </Link>
        <nav className="hidden md:flex items-center gap-1 text-sm font-bold text-subtle">
          {items.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={[
                "rounded-lg px-3 py-1.5 transition-colors hover:bg-hover hover:text-brand-dark",
                isActive(pathname, href) ? "text-brand" : "",
              ].join(" ")}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function BottomNav({ isAuthor }: { isAuthor: boolean }) {
  const pathname = usePathname();
  const items = useNavItems(isAuthor);

  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-10 bg-white border-t border-line flex pb-[env(safe-area-inset-bottom)]"
      aria-label="Primary"
    >
      {items.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            className={[
              "flex-1 flex flex-col items-center gap-1 py-2 text-xs font-bold transition-colors hover:bg-hover",
              active ? "text-brand" : "text-subtle",
            ].join(" ")}
          >
            <Icon className="size-[22px]" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
