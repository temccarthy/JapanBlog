import { headers } from "next/headers";

/**
 * Resolves the site's own origin for building absolute URLs (email links,
 * redirects) from within a Server Action or Route Handler. Vercel's own
 * env vars take priority over request headers — never client-controlled,
 * unlike x-forwarded-host/host, which ultimately come from the connecting
 * client and would let a spoofed Host header forge the origin.
 */
export async function getRequestOrigin(): Promise<string> {
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercelHost) {
    return `https://${vercelHost}`;
  }

  // No Vercel env means local dev — there's no untrusted proxy in front of
  // localhost, so the request's own Host header is safe to trust here.
  const headersList = await headers();
  const host = headersList.get("host") ?? "localhost:3000";
  const proto = headersList.get("x-forwarded-proto") ?? "http";
  return `${proto}://${host}`;
}
