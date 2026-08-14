"use client";

import { useActionState, useState } from "react";
import {
  updateAuthorCommentSettings,
  updateReaderDigestSchedule,
  type NotificationSettingsState,
} from "@/lib/actions/notification-settings";
import Button from "@/components/Button";
import FormError from "@/components/FormError";

const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const initialState: NotificationSettingsState = {};

const selectClass =
  "rounded-xl border-2 border-line px-3 py-1.5 outline-none focus:border-brand";

export default function NotificationSettingsPanel({
  commentFrequency,
  commentDigestDay,
  readerDigestDay,
}: {
  commentFrequency: string;
  commentDigestDay: number | null;
  readerDigestDay: number;
}) {
  const [selectedCommentFrequency, setSelectedCommentFrequency] =
    useState(commentFrequency);

  const [commentState, commentAction, commentPending] = useActionState(
    updateAuthorCommentSettings,
    initialState,
  );
  const [readerState, readerAction, readerPending] = useActionState(
    updateReaderDigestSchedule,
    initialState,
  );

  return (
    <div className="flex flex-col gap-6">
      <form action={commentAction} className="flex flex-col gap-2">
        <span className="text-sm font-bold text-subtle">
          Comment notifications
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <select
            name="commentFrequency"
            value={selectedCommentFrequency}
            onChange={(e) => setSelectedCommentFrequency(e.target.value)}
            className={selectClass}
          >
            <option value="off">Off</option>
            <option value="instant">Instant</option>
            <option value="daily">Daily digest</option>
            <option value="weekly">Weekly digest</option>
          </select>
          {selectedCommentFrequency === "weekly" && (
            <select
              name="commentDigestDay"
              defaultValue={commentDigestDay ?? 1}
              className={selectClass}
            >
              {DAYS.map((day, i) => (
                <option key={day} value={i}>
                  {day}
                </option>
              ))}
            </select>
          )}
          <Button type="submit" variant="ghost" size="sm" disabled={commentPending}>
            {commentPending ? "Saving…" : "Save"}
          </Button>
        </div>
        <FormError message={commentState.error} />
        {commentState.success && (
          <p className="text-sm font-semibold text-mint-ink">Saved.</p>
        )}
      </form>

      <form action={readerAction} className="flex flex-col gap-2">
        <span className="text-sm font-bold text-subtle">
          Weekly reader digest day
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <select
            name="readerDigestDay"
            defaultValue={readerDigestDay}
            className={selectClass}
          >
            {DAYS.map((day, i) => (
              <option key={day} value={i}>
                {day}
              </option>
            ))}
          </select>
          <Button type="submit" variant="ghost" size="sm" disabled={readerPending}>
            {readerPending ? "Saving…" : "Save"}
          </Button>
        </div>
        <FormError message={readerState.error} />
        {readerState.success && (
          <p className="text-sm font-semibold text-mint-ink">Saved.</p>
        )}
      </form>
    </div>
  );
}
