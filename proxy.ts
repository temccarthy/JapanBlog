import { NextRequest, NextResponse } from "next/server";
import { getIronSession } from "iron-session";
import { sessionOptions, type SessionData } from "@/lib/session";

export const config = {
  // relakkuma.jpg and self.jpg (static site photos, not post content) have
  // to be excluded too: next/image's optimizer fetches local /public
  // images via an internal HTTP request that carries no session cookie, so
  // without this exemption that request itself gets redirected to /login
  // and the optimizer chokes on the redirect body instead of image bytes.
  // maplibre-gl-worker.mjs/maplibre-gl-shared.mjs (008-post-locations/
  // plan.md's map feature) are fetched by a Web Worker's script-loading
  // requests — should carry the session cookie fine for an
  // already-logged-in tab same as any other same-origin request, but
  // excluding them removes session-timing edge cases entirely and
  // matches the other static-asset exemptions here.
  // api/cron/digests is hit by Vercel's own cron infrastructure, never a
  // browser — no session cookie to check, authenticated instead via the
  // CRON_SECRET bearer header the route itself verifies. api/cron/publish-
  // scheduled is hit by Upstash QStash the same way, gated by its own
  // SCHEDULED_PUBLISH_SECRET bearer header (013-scheduled-posts/plan.md §5).
  // api/webhooks/resend
  // is hit by Resend's infrastructure the same way, authenticated via its
  // Svix signature instead.
  // email-torii.png is the torii mark in every email (lib/emails/
  // EmailLayout.tsx), loaded by the reader's mail client, which never
  // has a session.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|relakkuma.jpg|self.jpg|email-torii.png|maplibre-gl-worker.mjs|maplibre-gl-shared.mjs|api/photos/upload|api/cron/digests|api/cron/publish-scheduled|api/webhooks/resend).*)",
  ],
};

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/login") {
    return NextResponse.next();
  }

  // Reached from an emailed link, possibly with no live session for this
  // site on the device it's opened on (e.g. a phone's mail app) — the
  // management token in the URL is that page's entire credential, not a
  // session (003-subscriptions/plan.md §3).
  if (
    request.nextUrl.pathname === "/subscriptions/confirm" ||
    request.nextUrl.pathname === "/subscriptions/manage"
  ) {
    return NextResponse.next();
  }

  const response = NextResponse.next();
  const session = await getIronSession<SessionData>(
    request,
    response,
    sessionOptions,
  );

  const needsAuthor = request.nextUrl.pathname.startsWith("/admin");
  const hasAccess = needsAuthor
    ? session.role === "author"
    : session.role != null;

  if (!hasAccess) {
    return redirectToLogin(request);
  }

  return response;
}

function redirectToLogin(request: NextRequest) {
  const loginUrl = request.nextUrl.clone();
  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  loginUrl.searchParams.set("next", next);
  return NextResponse.redirect(loginUrl);
}
