import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import { saveOrPublishContent } from "@/lib/actions/content";
import type { SaveContentState } from "@/lib/content-kind";

const FAILED_MESSAGES: Record<string, string> = {
  publish:
    "Couldn't reach the site, so this may not be published. It won't be tried again by itself.",
  schedule:
    "Couldn't reach the site, so this may not be scheduled. It won't be tried again by itself.",
};

// Sends the editor's saves, and keeps the last one that got no reply
// (026-offline-editing/plan.md §2-3). It may have been stored, so it goes
// again, unchanged, before anything newer: the server recognises it, and what
// follows can start from the right revision.
export function createSaveSender(postId: string) {
  let unsent: FormData | null = null;

  async function attempt(formData: FormData): Promise<SaveContentState> {
    try {
      const result = await saveOrPublishContent(postId, {}, formData);
      unsent = null;
      return result;
    } catch (error) {
      // Publishing, or a sign-in that lapsed: Next navigates.
      unstable_rethrow(error);
      if (unstable_isUnrecognizedActionError(error)) return { outOfDate: true };

      const intent = formData.get("intent");
      // Only ever repeated as a save, so a Publish or Schedule can't happen
      // later by itself.
      unsent = formData;
      unsent.set("intent", "save");
      unsent.delete("scheduledAt");
      return {
        unreachable: true,
        error: typeof intent === "string" ? FAILED_MESSAGES[intent] : undefined,
      };
    }
  }

  return async function send(formData: FormData): Promise<SaveContentState> {
    if (!unsent) return attempt(formData);

    const repeated = unsent;
    const first = await attempt(repeated);
    if (first.savedRevision === undefined) {
      // What was asked for now didn't happen either, so say so if it was a
      // Publish or Schedule.
      const intent = formData.get("intent");
      return first.unreachable && typeof intent === "string"
        ? { ...first, error: FAILED_MESSAGES[intent] }
        : first;
    }
    if (sameSubmission(repeated, formData)) return first;

    formData.set("revision", String(first.savedRevision));
    return { ...first, ...(await attempt(formData)) };
  };
}

function sameSubmission(a: FormData, b: FormData) {
  return JSON.stringify([...a]) === JSON.stringify([...b]);
}
