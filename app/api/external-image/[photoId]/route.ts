import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { photos } from "@/lib/db/schema";
import { fetchExternalImage } from "@/lib/external-image";
import { getSession } from "@/lib/session";

// Serves an external image (a Photo whose bytes live at an author-pasted
// sourceUrl) through this site's own origin, so a reader's browser never
// contacts the outside host (016-external-images/plan.md §5).
//
// - Never takes a URL from the request: the photo id is looked up, and only
//   the stored sourceUrl is ever fetched — this route can't be aimed at an
//   arbitrary address.
// - Gated twice: proxy.ts covers /api, and the session is re-checked here
//   (defense-in-depth against middleware bypass, see lib/require-author.ts).
// - Upstream headers aren't passed through — only a minimal, normalized
//   set is sent, with a CSP sandbox in case the bytes are ever opened as a
//   document.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function failure(status: number) {
  // no-store: a transient upstream failure must not be cached as the image.
  return new NextResponse(null, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ photoId: string }> },
) {
  const session = await getSession();
  if (!session.role) return failure(401);

  const { photoId } = await params;
  if (!UUID_PATTERN.test(photoId)) return failure(404);

  const [photo] = await db
    .select({ sourceUrl: photos.sourceUrl })
    .from(photos)
    .where(eq(photos.id, photoId));
  if (!photo?.sourceUrl) return failure(404);

  const result = await fetchExternalImage(photo.sourceUrl, {
    etag: request.headers.get("if-none-match") ?? undefined,
    lastModified: request.headers.get("if-modified-since") ?? undefined,
  });
  if (!result.ok) return failure(502);

  const headers = new Headers({
    // private: the route is behind the password gate, so no shared cache
    // may serve it. Not immutable: an outside host can change what a URL
    // serves; a day, then a cheap conditional revalidation.
    "Cache-Control": "private, max-age=86400",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  if (result.etag) headers.set("ETag", result.etag);
  if (result.lastModified) headers.set("Last-Modified", result.lastModified);

  if (result.status === 304) return new NextResponse(null, { status: 304, headers });

  headers.set("Content-Type", result.contentType);
  headers.set("Content-Length", String(result.bytes.length));
  return new NextResponse(new Uint8Array(result.bytes), { status: 200, headers });
}
