/**
 * Resolves a client-supplied `next` path against the request's own origin,
 * rejecting anything that would redirect off-site (absolute URLs,
 * protocol-relative `//evil.com`, backslash variants the WHATWG URL parser
 * normalizes to `//evil.com`) or back into a `/login` redirect loop.
 * Shared by middleware.ts (Edge) and the login Server Action (Node) — both
 * runtimes support the global URL API, so the same pure check works in both.
 */
export function safeNextPath(
  next: string | null | undefined,
  origin: string,
): string {
  if (!next) return "/";

  let target: URL;
  try {
    target = new URL(next, origin);
  } catch {
    return "/";
  }

  if (target.origin !== origin) return "/";
  if (target.pathname === "/login") return "/";

  return `${target.pathname}${target.search}${target.hash}`;
}
