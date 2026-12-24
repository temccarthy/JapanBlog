// A copy of the editor's unsaved title and body, kept on this device so it
// outlives the page: a reload forced by a new deploy, a closed tab, a
// sign-in that lapsed. Only ever offered back, never applied by itself: a
// restored draft autosaves, and on a published post that changes what
// readers see.
//
// Every call is safe when the browser refuses storage (private browsing, a
// full quota). There is then just no copy.

import { normalizeNewlines } from "@/lib/edit-session";

export interface DraftText {
  title: string;
  body: string;
}

export interface RecoverableDraft extends DraftText {
  // The post was saved again after this was written, so restoring it would
  // undo that.
  outdated: boolean;
}

const key = (postId: string) => `draft-backup:${postId}`;

// Titles and line endings are compared as the server stores them.
const sameText = (a: DraftText, b: DraftText) =>
  a.title.trim() === b.title.trim() &&
  normalizeNewlines(a.body) === normalizeNewlines(b.body);

// `saved` is the server's copy the writing started from.
export function keepDraftBackup(postId: string, text: DraftText, saved: DraftText) {
  try {
    localStorage.setItem(
      key(postId),
      JSON.stringify({
        title: text.title,
        body: text.body,
        saved: { title: saved.title, body: saved.body },
      }),
    );
  } catch {}
}

export function clearDraftBackup(postId: string) {
  try {
    localStorage.removeItem(key(postId));
  } catch {}
}

const isText = (value: unknown): value is DraftText =>
  typeof (value as DraftText | undefined)?.title === "string" &&
  typeof (value as DraftText).body === "string";

function read(postId: string): (DraftText & { saved: DraftText }) | null {
  try {
    const value = JSON.parse(localStorage.getItem(key(postId)) ?? "null");
    return isText(value) && isText((value as { saved?: unknown }).saved)
      ? (value as DraftText & { saved: DraftText })
      : null;
  } catch {
    return null;
  }
}

export function hasDraftBackup(postId: string) {
  return read(postId) !== null;
}

// Whether exactly this writing is safely kept.
export function isKept(postId: string, text: DraftText) {
  const kept = read(postId);
  return !!kept && sameText(kept, text);
}

// The kept writing, if the server's copy differs from it.
export function recoverableDraft(postId: string, server: DraftText): RecoverableDraft | null {
  const kept = read(postId);
  if (!kept) return null;
  if (sameText(kept, server)) {
    clearDraftBackup(postId);
    return null;
  }
  return { title: kept.title, body: kept.body, outdated: !sameText(kept.saved, server) };
}
