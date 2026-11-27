import { NextResponse, after } from "next/server";
import { deleteIfEmptyDraft } from "@/lib/actions/content";

// A real HTTP endpoint (not a Server Action) because navigator.sendBeacon
// needs a URL to POST to — it can't invoke a Server Action directly.
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  // deleteIfEmptyDraft's own grace-period sleep (see its comment) used to
  // run inline here, holding this response open for 3+ seconds — harmless
  // for sendBeacon (fire-and-forget by design) but meant the SPA-nav
  // fetch() cleanup call sat in flight that whole time for no reason, and
  // left the admin list showing a stale draft for several seconds after
  // an author navigated away. after() runs it once the response has
  // already gone out, so the browser doesn't wait on it — same grace
  // period, same protection against racing an in-flight save, just not
  // blocking the request that triggered it.
  after(() => deleteIfEmptyDraft(id));
  return NextResponse.json({ ok: true });
}
