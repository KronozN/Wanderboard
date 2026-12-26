import type { Entry, TripDay } from "../types";
import { reflow } from "./schedule";

export const reflowDays = (days: TripDay[]): TripDay[] =>
  days.map((day) => ({ ...day, entries: reflow(day.entries, day.date) }));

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
    const entries = day.entries.filter((entry) => entry.id !== entryId);
    if (i === toDay) {
      const before = entries.findIndex((entry) => entry.id === beforeId);
      entries.splice(before < 0 ? entries.length : before, 0, moving);
    }
    return { ...day, entries };
  });
}
