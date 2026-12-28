import type { Entry, TripDay } from "../types";
import { reflow, withTravel, type TravelTime } from "./schedule";

/** Re-times the days that differ from `before`. The others may hold times the traveller hasn't agreed to change. */
export const reflowChanged = (
  before: TripDay[],
  after: TripDay[],
  travel?: TravelTime,
): TripDay[] =>
  after.map((day, i) =>
    day === before[i]
      ? day
      : { ...day, entries: reflow(day.entries, day.date, travel) },
  );

export const withTravelTimes = (
  days: TripDay[],
  travel?: TravelTime,
): TripDay[] =>
  days.map((day) => ({
    ...day,
    entries: withTravel(day.entries, day.date, travel),
  }));

export const updateDay = (
  days: TripDay[],
  dayIndex: number,
  update: (entries: Entry[]) => Entry[],
): TripDay[] =>
  days.map((day, i) =>
    i === dayIndex ? { ...day, entries: update(day.entries) } : day,
  );

/** Moves an entry to the end of a day, or in front of `beforeId` when given. */
export function moveEntry(
  days: TripDay[],
  entryId: string,
  toDay: number,
  beforeId?: string,
): TripDay[] {
  const moving = days
    .flatMap((day) => day.entries)
    .find((entry) => entry.id === entryId);
  if (!moving || entryId === beforeId) return days;

  return days.map((day, i) => {
    if (i !== toDay && !day.entries.includes(moving)) return day;
    const entries = day.entries.filter((entry) => entry.id !== entryId);
    if (i === toDay) {
      const before = entries.findIndex((entry) => entry.id === beforeId);
      entries.splice(before < 0 ? entries.length : before, 0, moving);
    }
    return { ...day, entries };
  });
}
