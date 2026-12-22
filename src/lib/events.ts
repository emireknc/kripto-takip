import raw from "@/data/events.json";

export interface CalendarEvent {
  name: string;
  /** ms since epoch */
  time: number;
  source: string;
  note?: string;
}

/** Converts a wall-clock time in a time zone to an instant. */
export function zonedTime(date: string, time: string, timeZone: string): number {
  const guess = Date.parse(`${date}T${time}:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(guess);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const shown = Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`);
  return guess - (shown - guess);
}

export const EVENTS: CalendarEvent[] = (
  raw as { name: string; date: string; time: string; timeZone: string; source: string; note?: string }[]
)
  .map(({ date, time, timeZone, ...e }) => ({ ...e, time: zonedTime(date, time, timeZone) }))
  .sort((a, b) => a.time - b.time);
