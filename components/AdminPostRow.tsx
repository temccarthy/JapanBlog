"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";

export function AdminPostRow({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <li
      onClick={(e) => {
        // The row wraps a real <Link> to this same href (for the
        // thumbnail/title) — if the click came from inside it, let that
        // anchor's own native navigation handle it (including modifier-
        // click-to-open-in-new-tab, middle-click, etc.) instead of also
        // firing router.push here, which pushed a second, duplicate
        // history entry and broke modifier-clicks every time.
        if ((e.target as HTMLElement).closest("a")) return;
        router.push(href);
      }}
      className={cn(className, "cursor-pointer")}
    >
      {children}
    </li>
  );
}

// Publish/Delete live inside the row but must not trigger the row's own
// navigate-to-edit click handler above.
export function StopRowClick({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div onClick={(e) => e.stopPropagation()} className={className}>
      {children}
    </div>
  );
}
