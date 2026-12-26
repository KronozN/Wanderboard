import type { Place } from "../types";

export const MINUTES_PER_DAY = 24 * 60;
export const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;
/** Closing this long after midnight still counts as the previous day's trading. */
const LATE_CLOSE_MINUTES = 6 * 60;

const pad = (value: number) => String(value).padStart(2, "0");
const utcMidnight = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);
const weekday = (isoDate: string) => utcMidnight(isoDate).getUTCDay();

export function addDays(isoDate: string, count: number): string {
  const date = utcMidnight(isoDate);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

/** True for a real calendar date written YYYY-MM-DD, so not for 2027-02-31. */
export function isIsoDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const date = utcMidnight(text);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

/** Days in a trip, counting both the first and last. NaN when either date is incomplete. */
export const tripLength = (firstDay: string, lastDay: string) =>
  (utcMidnight(lastDay).getTime() - utcMidnight(firstDay).getTime()) /
    (MINUTES_PER_DAY * 60_000) +
  1;

/** Empty when the first day is missing or incomplete. */
export const lastDayOf = (firstDay: string, days: number) =>
  Number.isNaN(utcMidnight(firstDay).getTime())
    ? ""
    : addDays(firstDay, days - 1);

export function localToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Minutes from midnight to "HH:MM". */
export const hhmm = (minutes: number) =>
  `${pad(Math.floor(minutes / 60) % 24)}:${pad(minutes % 60)}`;

export function parseHHMM(text: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(text);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const remainder = minutes % 60;
  return `${Math.floor(minutes / 60)} h${remainder ? ` ${remainder} min` : ""}`;
}

export const dateLabel = (isoDate: string) =>
  utcMidnight(isoDate).toLocaleDateString("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

/** true/false when hours are published, undefined when they are not. */
export function isOpen(
  place: Place,
  date: string,
  start: number,
  end: number,
): boolean | undefined {
  if (!place.hours) return undefined;
  const dayOffset = weekday(date) * MINUTES_PER_DAY;
  // Periods can run past the end of the week, so also test the visit one week later.
  return place.hours.some(([opens, closes]) =>
    [0, MINUTES_PER_WEEK].some(
      (shift) =>
        dayOffset + start + shift >= opens && dayOffset + end + shift <= closes,
    ),
  );
}

/** Earliest minute on `date`, at or after `from`, when a visit fits. null = never; undefined = hours unknown. */
export function nextOpening(
  place: Place,
  date: string,
  from: number,
  visitMinutes: number,
): number | null | undefined {
  if (!place.hours) return undefined;
  const fitsAt = (minute: number) =>
    isOpen(place, date, minute, minute + visitMinutes);
  if (fitsAt(from)) return from;

  const dayOffset = weekday(date) * MINUTES_PER_DAY;
  const openings = place.hours
    .map(([opens]) => opens - dayOffset)
    .filter(
      (minute) => minute >= from && minute < MINUTES_PER_DAY && fitsAt(minute),
    );
  return openings.length ? Math.min(...openings) : null;
}

/** undefined when hours are not published. */
export function openDaysPerWeek(place: Place): number | undefined {
  const { hours } = place;
  if (!hours) return undefined;
  const opensOn = (day: number) =>
    hours.some(
      ([opens, closes]) =>
        opens < (day + 1) * MINUTES_PER_DAY &&
        closes > day * MINUTES_PER_DAY + LATE_CLOSE_MINUTES,
    );
  return [0, 1, 2, 3, 4, 5, 6].filter(opensOn).length;
}
