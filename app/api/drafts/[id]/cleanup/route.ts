import { NextResponse } from "next/server";
import { deleteIfEmptyDraft } from "@/lib/actions/posts";

// A real HTTP endpoint (not a Server Action) because navigator.sendBeacon
// needs a URL to POST to — it can't invoke a Server Action directly.
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await deleteIfEmptyDraft(id);
  return NextResponse.json({ ok: true });
}
