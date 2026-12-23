import { NextRequest, NextResponse } from "next/server";
import { isValidBearer } from "@/lib/bearer";
import { publishDueContent } from "@/lib/content-lifecycle";
import { rearmUpcomingTimers } from "@/lib/schedule-timer";
import {
  runAuthorCommentDigestIfDue,
  runReaderDigestIfDue,
} from "@/lib/digest-send";
import { sweepOrphanBlobs } from "@/lib/orphan-blob-sweep";

// The site's one daily maintenance run, despite the name: scheduled
// publishing, digests, and the orphan Blob sweep.
// Hit by Vercel Cron once a day (vercel.json), never by a browser — no
// session, authenticated via the CRON_SECRET bearer header Vercel sends
// automatically when the env var is set (003-subscriptions/plan.md §1).
// Exempted from proxy.ts's session gate the same way api/photos/upload is.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("CRON_SECRET is not set — see .env.example.");
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }

  const authHeader = request.headers.get("authorization");
  if (!isValidBearer(authHeader, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = new Date();
  const results: Record<string, "ok" | "error"> = {};

  // Scheduled posts first (013-scheduled-posts/plan.md §5): publishing
  // anything that was due before the digest means it lands in that digest
  // instead of falling behind lastReaderDigestSentAt. This is also the
  // backstop for a lost QStash timer.
  try {
    await publishDueContent();
    results.publishDue = "ok";
  } catch (error) {
    console.error("Publishing due scheduled content failed:", error);
    results.publishDue = "error";
  }

  try {
    await rearmUpcomingTimers();
    results.rearm = "ok";
  } catch (error) {
    console.error("Re-arming scheduled publish timers failed:", error);
    results.rearm = "error";
  }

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

  // Last, so nothing above waits on listing the whole Blob store.
  try {
    await sweepOrphanBlobs(now);
    results.orphanBlobs = "ok";
  } catch (error) {
    console.error("Orphan blob sweep failed:", error);
    results.orphanBlobs = "error";
  }

  return NextResponse.json(results);
}
