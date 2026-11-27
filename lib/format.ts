const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const dayAndTime = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

/** "Just now", "12 min ago", "Today, 3:42 PM", "Nov 3, 3:42 PM", "Mar 4, 2025". */
export function relativeTime(date: Date, now: Date = new Date()): string {
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 60_000) return "Just now";
  if (diffMs < 60 * 60_000) return `${Math.floor(diffMs / 60_000)} min ago`;
  if (date.toDateString() === now.toDateString()) return `Today, ${time.format(date)}`;
  if (date.getFullYear() === now.getFullYear()) return dayAndTime.format(date);
  return day.format(date);
}

export const formatStamp = (date: Date) => dayAndTime.format(date);
