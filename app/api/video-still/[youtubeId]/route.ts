import { NextRequest, NextResponse } from "next/server";

// Proxies a video's still through this site's own origin — pointing the
// reader's browser straight at i.ytimg.com would break spec §8's "opening a
// post with a video makes no request to YouTube" the moment that video's
// still is the post's hero (012-video-support/plan.md §2). Sits behind
// proxy.ts's gate like every other route.
const ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ youtubeId: string }> },
) {
  const { youtubeId } = await params;
  if (!ID_PATTERN.test(youtubeId)) {
    return new NextResponse(null, { status: 404 });
  }

  // maxresdefault.jpg looks best but doesn't exist for every video;
  // hqdefault.jpg is the one size YouTube guarantees for every upload, so
  // it's the fallback rather than a second point of failure.
  for (const size of ["maxresdefault", "hqdefault"]) {
    const upstream = await fetch(`https://i.ytimg.com/vi/${youtubeId}/${size}.jpg`);
    if (upstream.ok) {
      return new NextResponse(upstream.body, {
        headers: {
          "Content-Type": upstream.headers.get("Content-Type") ?? "image/jpeg",
          // A given video's thumbnail is stable — immutable is safe. private
          // because the route is behind the password gate, so a shared cache
          // must not serve it to someone without a session.
          "Cache-Control": "private, max-age=31536000, immutable",
        },
      });
    }
  }

  return new NextResponse(null, { status: 404 });
}
