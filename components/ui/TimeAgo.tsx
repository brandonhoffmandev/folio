"use client";

import { useSyncExternalStore } from "react";
import { relativeTime } from "@/lib/format";

// Re-render every 30s so "Just now" ages; formatting in the browser keeps times in the reader's timezone.
const subscribe = (notify: () => void) => {
  const id = setInterval(notify, 30_000);
  return () => clearInterval(id);
};
const tick = () => Math.floor(Date.now() / 30_000);
const serverTick = () => -1;

export function TimeAgo({ date, prefix }: { date: Date | string; prefix?: string }) {
  const value = typeof date === "string" ? new Date(date) : date;
  const current = useSyncExternalStore(subscribe, tick, serverTick);
  const label = current === -1 ? "" : relativeTime(value);
  return (
    <time dateTime={value.toISOString()} title={value.toLocaleString()} suppressHydrationWarning>
      {label && prefix ? `${prefix} ${label.charAt(0).toLowerCase()}${label.slice(1)}` : label}
    </time>
  );
}
