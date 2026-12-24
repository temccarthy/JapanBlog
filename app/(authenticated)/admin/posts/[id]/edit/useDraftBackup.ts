"use client";

import { useCallback, useEffect, useState } from "react";
import {
  clearDraftBackup,
  isKept,
  keepDraftBackup,
  recoverableDraft,
  type DraftText,
  type RecoverableDraft,
} from "@/lib/draft-backup";

// Keeps the editor's unsaved title and body on this device
// (lib/draft-backup.ts), and offers back what an earlier visit left there.
export function useDraftBackup({
  postId,
  text,
  saved,
  dirty,
  restore,
}: {
  postId: string;
  text: DraftText;
  saved: DraftText;
  dirty: boolean;
  restore: (text: DraftText) => void;
}) {
  // undefined until storage has been read. Nothing is written or cleared
  // before then, or while an offer is waiting, so neither can lose it.
  const [offer, setOffer] = useState<RecoverableDraft | null | undefined>(undefined);

  // Read after mount, not during render: the server has no storage, and the
  // two renders must match.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOffer(recoverableDraft(postId, saved));
    // Only what the page loaded with decides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [postId]);

  const { title, body } = text;
  const { title: savedTitle, body: savedBody } = saved;
  useEffect(() => {
    if (offer !== null) return;
    if (dirty) {
      keepDraftBackup(postId, { title, body }, { title: savedTitle, body: savedBody });
    } else {
      clearDraftBackup(postId);
    }
  }, [postId, offer, dirty, title, body, savedTitle, savedBody]);

  const answered = offer === null;
  return {
    offer: offer ?? null,
    // Whether a reload now would lose none of the title or body.
    holdsCurrent: () => isKept(postId, text),
    restore: () => {
      if (offer) restore(offer);
      setOffer(null);
    },
    discard: () => {
      clearDraftBackup(postId);
      setOffer(null);
    },
    // The author chose to leave without saving. An unanswered offer is
    // earlier writing they haven't looked at, so it stays.
    forget: useCallback(() => {
      if (answered) clearDraftBackup(postId);
    }, [postId, answered]),
  };
}
