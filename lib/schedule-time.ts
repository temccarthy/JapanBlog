// The browser turns the picker's local clock time into a real moment before
// submitting (components/ScheduleDialog.tsx), so the device's time zone never
// reaches the server and this only deals in ISO strings
// (013-scheduled-posts/plan.md §7).
export type ParsedScheduledAt =
  | { ok: true; at: Date }
  | { ok: false; error: string };

export function parseScheduledAt(
  raw: FormDataEntryValue | null,
  now: Date,
): ParsedScheduledAt {
  if (typeof raw !== "string" || raw.trim() === "") {
    return { ok: false, error: "Choose a day and time." };
  }
  const at = new Date(raw);
  if (Number.isNaN(at.getTime())) {
    return { ok: false, error: "Choose a day and time." };
  }
  if (at.getTime() <= now.getTime()) {
    return { ok: false, error: "That time has already passed." };
  }
  return { ok: true, at };
}
