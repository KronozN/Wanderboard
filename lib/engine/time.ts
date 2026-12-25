import type { Place } from "../types";
const DAY = 1440, WEEK = 7 * DAY;

export const addDays = (iso: string, n: number) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const weekday = (iso: string) => new Date(iso + "T00:00:00Z").getUTCDay();
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const parseHHMM = (s: string) => { const m = /^(\d{2}):(\d{2})$/.exec(s); return m ? +m[1] * 60 + +m[2] : null; };
export const duration = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
export const dateLabel = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** true/false when hours are published, undefined when they are not. */
export function isOpen(p: Place, date: string, start: number, end: number): boolean | undefined {
  if (!p.hours) return undefined;
  const a = weekday(date) * DAY + start, b = weekday(date) * DAY + end;
  return p.hours.some(([o, c]) => [0, WEEK].some(s => a + s >= o && b + s <= c));
}

/** Earliest minute on `date`, at or after `from`, when a visit of `dur` fits. null = never; undefined = hours unknown. */
export function nextOpening(p: Place, date: string, from: number, dur: number): number | null | undefined {
  if (!p.hours) return undefined;
  if (isOpen(p, date, from, from + dur)) return from;
  const base = weekday(date) * DAY;
  const starts = p.hours.map(([o]) => o - base).filter(m => m >= from && m < DAY && isOpen(p, date, m, m + dur));
  return starts.length ? Math.min(...starts) : null;
}
export const openDaysPerWeek = (p: Place) => p.hours && [0, 1, 2, 3, 4, 5, 6].filter(d => p.hours!.some(([o, c]) => o < (d + 1) * DAY && c > d * DAY + 360)).length;
