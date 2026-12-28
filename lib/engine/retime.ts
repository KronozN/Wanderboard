import type { Entry, Trip } from "../types";
import {
  dayIssues,
  newIssues,
  reflow,
  type Issue,
  type TravelTime,
} from "./schedule";

export interface Move {
  entry: Entry;
  /** Minutes from midnight. */
  newStart: number;
}

/** New times for a day whose stops are too close together. */
export interface Retiming {
  dayIndex: number;
  entries: Entry[];
  moves: Move[];
  /** Problems the new times would cause, such as arriving after closing. */
  newIssues: Issue[];
}

const countOverlaps = (entries: Entry[], date: string) =>
  dayIssues(entries, date).filter(({ kind }) => kind === "overlap").length;

/** Suggests new times where there isn't enough time to travel. Changes nothing. */
export function findRetimings(
  trip: Trip,
  travel: TravelTime,
  today: string,
): Retiming[] {
  return trip.days.flatMap(({ date, entries }, dayIndex) => {
    if (date < today) return [];
    const overlaps = countOverlaps(entries, date);
    if (!overlaps) return [];

    const retimed = reflow(entries, date, travel);
    // Locked stops stay where they are, so new times can't always help.
    if (countOverlaps(retimed, date) >= overlaps) return [];
    const moves = entries.flatMap((entry, i) =>
      entry.start === retimed[i].start
        ? []
        : [{ entry, newStart: retimed[i].start }],
    );
    return [
      {
        dayIndex,
        entries: retimed,
        moves,
        newIssues: newIssues(entries, retimed, date, trip.wheelchair),
      },
    ];
  });
}

export const applyRetiming = (
  trip: Trip,
  { dayIndex, entries }: Retiming,
): Trip => ({
  ...trip,
  days: trip.days.map((day, i) => (i === dayIndex ? { ...day, entries } : day)),
});
