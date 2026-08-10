import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

/**
 * Independently re-verifies the author role at every role-dependent entry
 * point (pages and Server Actions), not just in proxy.ts's middleware
 * guard — defense in depth against middleware-bypass CVEs (e.g.
 * CVE-2025-29927), per plan.md §3.
 */
export async function requireAuthor() {
  const session = await getSession();
  if (session.role !== "author") {
    redirect("/login");
  }
  return session;
}
