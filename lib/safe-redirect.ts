/**
 * Resolves a client-supplied `next` path against the request's own origin,
 * rejecting anything that would redirect off-site (absolute URLs,
 * protocol-relative `//evil.com`, backslash variants the WHATWG URL parser
 * normalizes to `//evil.com`) or back into a `/login` redirect loop.
 * Used by the login Server Action to validate the client-supplied `next`
 * redirect target. proxy.ts builds its own `next` from the current
 * request's own (server-trusted) URL rather than untrusted input, so it
 * has no need for this check — don't assume it's covered there too.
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
