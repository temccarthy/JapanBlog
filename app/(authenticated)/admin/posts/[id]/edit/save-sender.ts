import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import type { SaveContentState } from "@/lib/content-kind";

const FAILED_MESSAGES: Record<string, string> = {
  publish:
    "Couldn't reach the site, so this may not be published. It won't be tried again by itself.",
  schedule:
    "Couldn't reach the site, so this may not be scheduled. It won't be tried again by itself.",
};

function failedMessage(formData: FormData): string | undefined {
  const intent = formData.get("intent");
  return typeof intent === "string" ? FAILED_MESSAGES[intent] : undefined;
}

// A Publish or Schedule held up longer than this by the save before it is
// dropped. By then the author may have been told the site can't be reached.
const TOO_LATE_MS = 10_000;

// Sends the editor's saves through `save` (the Server Action), and keeps the
// last one that got no reply (026-offline-editing/plan.md §2-3). It may have
// been stored, so it goes again, unchanged, before anything newer: the server
// recognises it, and what follows can start from the right revision.
export function createSaveSender(save: (formData: FormData) => Promise<SaveContentState>) {
  let unsent: FormData | null = null;

  async function attempt(formData: FormData): Promise<SaveContentState> {
    try {
      const result = await save(formData);
      unsent = null;
      return result;
    } catch (error) {
      // Publishing, or a sign-in that lapsed: Next navigates.
      unstable_rethrow(error);
      if (unstable_isUnrecognizedActionError(error)) return { outOfDate: true };

      const message = failedMessage(formData);
      // Only ever repeated as a save, so a Publish or Schedule can't happen
      // later by itself.
      unsent = formData;
      unsent.set("intent", "save");
      unsent.delete("scheduledAt");
      return { unreachable: true, error: message };
    }
  }

  return async function send(formData: FormData): Promise<SaveContentState> {
    if (!unsent) return attempt(formData);

    const repeated = unsent;
    const asked = Date.now();
    const first = await attempt(repeated);
    if (first.savedRevision === undefined) {
      // What was asked for now didn't happen either, so say so if it was a
      // Publish or Schedule.
      return first.unreachable ? { ...first, error: failedMessage(formData) } : first;
    }
    if (sameSubmission(repeated, formData)) return first;

    const message = failedMessage(formData);
    if (message && Date.now() - asked > TOO_LATE_MS) {
      return { ...first, unreachable: true, error: message };
    }

    formData.set("revision", String(first.savedRevision));
    return { ...first, ...(await attempt(formData)) };
  };
}

function sameSubmission(a: FormData, b: FormData) {
  return JSON.stringify([...a]) === JSON.stringify([...b]);
}
