"use client";

import { useRef, useState } from "react";
import Button from "@/components/Button";
import { splitCaretClass } from "@/components/splitButton";
import { ChevronDownIcon } from "@/components/icons";
import ScheduledLabel from "@/components/ScheduledLabel";

// "2026-11-07T18:00", the format <input type="datetime-local"> wants, in the
// device's own zone.
function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// "JST", "EST" and the like. English only has short names for a few zones
// (US ones); elsewhere it falls back to "GMT+9", and the Japanese locale
// knows JST, so try that before accepting the offset form.
function zoneAbbreviation(): string {
  const short = (locale: string) =>
    new Intl.DateTimeFormat(locale, { timeZoneName: "short" })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value ?? "";
  const english = short("en-US");
  if (!english.startsWith("GMT+") && !english.startsWith("GMT-")) return english;
  const japanese = short("ja-JP");
  return japanese.startsWith("GMT") ? english : japanese;
}

// The next quarter hour, so the default is always still in the future when
// the author confirms it.
function nextQuarterHour(): Date {
  const step = 15 * 60 * 1000;
  return new Date(Math.ceil(Date.now() / step) * step);
}

// The arrow beside Publish and the sheet it opens (013-scheduled-posts/
// plan.md §8). A native <dialog> rather than a popover: the top layer escapes
// the admin list's overflow-hidden and the edit page's fixed bar, and brings
// Escape, focus trapping and a touch-sized sheet for free.
//
// The browser turns the picker's local clock time into a real moment here
// (new Date(value).toISOString()) and hands it to onSchedule; that's the only
// place a local time becomes a moment. The input has no required/min, and
// has no name, so it never rides along on a Save or autosave submission;
// confirm does a JS check and the server is the authority.
export default function ScheduleDialog({
  scheduledAt,
  disabled,
  onSchedule,
  onCancelSchedule,
}: {
  scheduledAt: Date | null;
  disabled?: boolean;
  onSchedule: (iso: string) => void;
  onCancelSchedule: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const [zone, setZone] = useState("");
  // What the author last typed, kept across closing and reopening the dialog
  // until it's confirmed or the schedule is cancelled.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const backdropPressRef = useRef(false);
  const draftRef = useRef<string | null>(null);

  function open() {
    setError(undefined);
    setZone(zoneAbbreviation());
    if (inputRef.current) {
      inputRef.current.value =
        draftRef.current ??
        toLocalInputValue(scheduledAt ?? nextQuarterHour());
    }
    dialogRef.current?.showModal();
    // showModal() focuses the first focusable element, which would be the
    // date input. Starting with it focused seems to make Firefox's picker
    // close again when the calendar icon is tapped, so park focus on the
    // heading instead.
    headingRef.current?.focus();
  }

  function confirm() {
    if (disabled) return;
    const value = inputRef.current?.value ?? "";
    const at = value ? new Date(value) : null;
    if (!at || Number.isNaN(at.getTime())) {
      setError("Choose a day and time.");
      return;
    }
    if (at.getTime() <= Date.now()) {
      setError("That time has already passed.");
      return;
    }
    draftRef.current = null;
    dialogRef.current?.close();
    onSchedule(at.toISOString());
  }

  return (
    <>
      <button
        type="button"
        aria-label={scheduledAt ? "Reschedule" : "Schedule"}
        title={scheduledAt ? "Reschedule" : "Schedule"}
        disabled={disabled}
        onClick={open}
        className={splitCaretClass}
      >
        <ChevronDownIcon />
      </button>
      <dialog
        ref={dialogRef}
        onPointerDown={(e) => {
          backdropPressRef.current = e.target === dialogRef.current;
        }}
        onClick={(e) => {
          // Only a press that both started and ended on the <dialog> itself
          // is a backdrop click. The padding lives on the inner div, so the
          // dialog's own box is the backdrop and nothing else, and a click
          // that merely ends here (e.g. dismissing the native picker) is
          // ignored.
          if (e.target === dialogRef.current && backdropPressRef.current) {
            dialogRef.current?.close();
          }
          backdropPressRef.current = false;
        }}
        className="m-auto w-[min(92vw,22rem)] rounded-2xl border-2 border-line bg-surface p-0 text-ink backdrop:bg-black/40"
      >
        <div className="flex flex-col gap-3 p-5">
          <h2 ref={headingRef} tabIndex={-1} className="text-lg font-extrabold outline-none">
            {scheduledAt ? "Reschedule a Post" : "Schedule a Post"}
            {zone && (
              <span className="ml-2 text-sm font-semibold text-subtle">({zone})</span>
            )}
          </h2>
          {scheduledAt && (
            <p className="text-sm text-subtle font-semibold">
              <ScheduledLabel scheduledAt={scheduledAt} />
            </p>
          )}
          <div className="relative">
            <input
              ref={inputRef}
              type="datetime-local"
              aria-label="Publish date and time"
              onChange={(e) => {
                draftRef.current = e.target.value || null;
                setError(undefined);
              }}
              onKeyDown={(e) => {
                // Enter would otherwise submit the surrounding Save form.
                if (e.key === "Enter") {
                  e.preventDefault();
                  confirm();
                }
              }}
              className="max-sm:pointer-events-none min-w-0 rounded-xl border-2 border-line px-4 py-3 w-full text-base outline-none focus:border-brand"
            />
            {/* Firefox on small screens closes the picker again when its own
                calendar icon opens it the first time, so on small screens
                the input ignores touches and this button opens the picker
                itself. */}
            <button
              type="button"
              aria-label="Open date picker"
              onClick={() => {
                try {
                  inputRef.current?.showPicker();
                } catch {
                  inputRef.current?.focus();
                }
              }}
              className="absolute inset-0 sm:hidden"
            />
          </div>
          {error && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {error}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {scheduledAt && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  draftRef.current = null;
                  dialogRef.current?.close();
                  onCancelSchedule();
                }}
                className="mr-auto text-sm font-bold text-danger hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Cancel schedule
              </button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => dialogRef.current?.close()}
            >
              Close
            </Button>
            <Button type="button" size="sm" disabled={disabled} onClick={confirm}>
              {scheduledAt ? "Reschedule" : "Schedule"}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
