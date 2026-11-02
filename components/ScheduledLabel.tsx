"use client";

import { useSyncExternalStore } from "react";
import { formatScheduledTime } from "@/lib/format-date";

const subscribe = () => () => {};
const serverSnapshot = () => "Scheduled";

// "Scheduled Nov 7, 2026, 6:00 PM JST" in the device's own time zone. The
// server can't know the zone, so its snapshot is plain "Scheduled" and the
// time fills in on the client (013-scheduled-posts/plan.md §8).
// suppressHydrationWarning wouldn't work here: React doesn't patch mismatched
// server text.
export default function ScheduledLabel({ scheduledAt }: { scheduledAt: Date }) {
  const label = useSyncExternalStore(
    subscribe,
    () => {
      const time = `Scheduled ${formatScheduledTime(scheduledAt)}`;
      // Still a draft past its time: a timer was lost. The daily sweep will
      // publish it; this is the visible sign.
      return scheduledAt.getTime() <= Date.now()
        ? `${time} · going out shortly`
        : time;
    },
    serverSnapshot,
  );
  return <>{label}</>;
}
