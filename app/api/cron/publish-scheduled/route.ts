import { NextRequest, NextResponse } from "next/server";
import { isValidBearer } from "@/lib/bearer";
import { publishDueContent } from "@/lib/content-lifecycle";

// Hit by Upstash QStash at a scheduled post's time, never by a browser — no
// session, authenticated via the SCHEDULED_PUBLISH_SECRET bearer header QStash
// forwards. Exempted from proxy.ts's session gate the same way
// api/cron/digests is. Takes no input: it can't be pointed at an item or a
// time, only told to publish whatever is already due
// (013-scheduled-posts/plan.md §5). Its own secret, not CRON_SECRET, because
// a third party stores this one.
export async function POST(request: NextRequest) {
  const secret = process.env.SCHEDULED_PUBLISH_SECRET;
  if (!secret) {
    console.error("SCHEDULED_PUBLISH_SECRET is not set — see .env.example.");
    return NextResponse.json({ error: "Not configured" }, { status: 500 });
  }

  const authHeader = request.headers.get("authorization");
  if (!isValidBearer(authHeader, secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await publishDueContent();
    return NextResponse.json(result);
  } catch (error) {
    // 500 so QStash retries.
    console.error("Publishing due scheduled content failed:", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
