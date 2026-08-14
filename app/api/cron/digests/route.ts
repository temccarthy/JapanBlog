import { NextRequest, NextResponse } from "next/server";
import {
  runAuthorCommentDigestIfDue,
  runReaderDigestIfDue,
} from "@/lib/digest-send";

// Hit by Vercel Cron once a day (vercel.json), never by a browser — no
// session, authenticated via the CRON_SECRET bearer header Vercel sends
// automatically when the env var is set (003-subscriptions/plan.md §1).
// Exempted from proxy.ts's session gate the same way api/photos/upload is.
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const results: Record<string, "ok" | "error"> = {};

  // Independent of each other — one type failing must not stop the other
  // from being checked/sent.
  try {
    await runReaderDigestIfDue(now);
    results.reader = "ok";
  } catch (error) {
    console.error("Reader digest run failed:", error);
    results.reader = "error";
  }

  try {
    await runAuthorCommentDigestIfDue(now);
    results.comment = "ok";
  } catch (error) {
    console.error("Author comment digest run failed:", error);
    results.comment = "error";
  }

  return NextResponse.json(results);
}
