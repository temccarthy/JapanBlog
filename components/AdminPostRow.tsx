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
      onClick={() => router.push(href)}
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
