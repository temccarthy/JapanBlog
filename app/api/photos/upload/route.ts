import { NextRequest, NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { getSession } from "@/lib/session";
import { describeMutationError } from "@/lib/mutation-error";

// 10 MB — generous headroom over the client's ~2000px re-encode output,
// still bounded well under Blob's free-tier limits.
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const body = (await request.json()) as HandleUploadBody;

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => {
        const session = await getSession();
        if (session.role !== "author") {
          throw new Error("Not authorized.");
        }
        return {
          allowedContentTypes: ["image/jpeg", "image/webp"],
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {
        // No-op: the Photo row insert happens client-side via the
        // insertPhoto Server Action after upload() resolves (plan.md §2).
        // This callback fires server-to-server with no session cookie and
        // no browser Origin header, so it can't safely be the write path —
        // onBeforeGenerateToken above is the actual enforcement point.
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (error) {
    return NextResponse.json(
      { error: describeMutationError(error, "Upload token error.") },
      { status: 400 },
    );
  }
}
