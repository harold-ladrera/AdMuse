// Times are shown in UTC until we know the user's time zone.
const timeFormat = new Intl.DateTimeFormat("en-US", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

const dayFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

/** "10:24" */
export function formatTime(iso: string) {
  return timeFormat.format(new Date(iso));
}

/** "10:24" when the date is today, otherwise "Dec 9". */
export function formatChatDate(iso: string, now: Date) {
  const date = new Date(iso);
  const sameDay = date.toISOString().slice(0, 10) === now.toISOString().slice(0, 10);
  return sameDay ? timeFormat.format(date) : dayFormat.format(date);
}

/** "Jan 15, 2027" */
export function formatDay(date: Date): string {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

/** "Dec 2026" */
export function formatMonth(date: Date): string {
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" }).format(date);
}

/** The first day of the next UTC month, such as "January 1". */
export function formatNextMonth(now: Date): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" }).format(next);
}

/** Cuts long text to `max` characters, ending in "…". */
export function shorten(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}
