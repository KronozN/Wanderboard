import { distanceKm, type Coordinates } from "../geo";
import type { Entry, Place } from "../types";
import { hhmm, isOpen, nextOpening } from "./time";

export const DAY_START = 9 * 60;
export const DAY_END = 21 * 60;
/** Waiting this long for a place to open is fine. Longer gaps are flagged instead. */
const MAX_WAIT_MINUTES = 120;

const STREET_DETOUR = 1.3; // streets are rarely straight
const MAX_WALK_KM = 1.5;
const WALK_KMH = 4.5;
const TRANSIT_KMH = 22;
const TRANSIT_WAIT_MINUTES = 10;

const PRIOR_RATING = 4;
const PRIOR_REVIEWS = 200;

const roundUpToFive = (minutes: number) => Math.ceil(minutes / 5) * 5;
const clampToUnit = (value: number) => Math.min(1, Math.max(0, value));

/** Rough door-to-door estimate from straight-line distance. Not a route: replace with a routing provider for real times. */
export function travelMins(from: Coordinates, to: Coordinates): number {
  const distance = distanceKm(from, to) * STREET_DETOUR;
  return roundUpToFive(
    distance <= MAX_WALK_KM
      ? (distance / WALK_KMH) * 60
      : TRANSIT_WAIT_MINUTES + (distance / TRANSIT_KMH) * 60,
  );
}

/** Rating pulled toward 4.0 when there are few reviews, on 0–1. */
export function quality({ rating, reviews }: Place): number {
  const adjusted =
    (rating * reviews + PRIOR_RATING * PRIOR_REVIEWS) /
    (reviews + PRIOR_REVIEWS);
  return clampToUnit((adjusted - 3) / 2);
}

export const newEntry = (place: Place): Entry => ({
  id: crypto.randomUUID(),
  place,
  start: DAY_START,
  dur: place.visitMins,
  travel: 0,
});

function startTime(entry: Entry, date: string, arrival: number): number {
  if (entry.lockedAt !== undefined) return entry.lockedAt;
  if (entry.done) return entry.start;
  const start = roundUpToFive(arrival);
  const opens = nextOpening(entry.place, date, start, entry.dur);
  return opens != null && opens - start <= MAX_WAIT_MINUTES ? opens : start;
}

/** Recomputes times in the given order. Locked and completed entries never move. */
export function reflow(entries: Entry[], date: string): Entry[] {
  let freeFrom = DAY_START;
  return entries.map((entry, i) => {
    const travel = i ? travelMins(entries[i - 1].place, entry.place) : 0;
    const start = startTime(entry, date, freeFrom + travel);
    freeFrom = Math.max(freeFrom, start + entry.dur);
    return { ...entry, travel, start };
  });
}

export interface Issue {
  entryId: string;
  kind: "closed" | "overlap" | "late" | "reported" | "access";
  msg: string;
}
type Problem = Omit<Issue, "entryId">;

function openingProblem(entry: Entry, date: string): Problem | null {
  const { place, start } = entry;
  const end = start + entry.dur;
  if (place.closed)
    return { kind: "reported", msg: "Google lists this place as closed." };
  if (entry.reportedClosed)
    return { kind: "reported", msg: "You marked this place as closed." };
  if (isOpen(place, date, start, end) === false)
    return {
      kind: "closed",
      msg: `Not open for the whole visit (${hhmm(start)}–${hhmm(end)}).`,
    };
  return null;
}

function overlapProblem(
  entry: Entry,
  previous: Entry | undefined,
): Problem | null {
  if (!previous) return null;
  if (previous.start + previous.dur + entry.travel <= entry.start) return null;
  return {
    kind: "overlap",
    msg: `Not enough time to get here from ${previous.place.name}.`,
  };
}

function lateProblem(entry: Entry): Problem | null {
  if (entry.start + entry.dur <= DAY_END) return null;
  return { kind: "late", msg: `Runs past ${hhmm(DAY_END)}.` };
}

function accessProblem({ place }: Entry): Problem | null {
  if (place.wheelchair === true) return null;
  return {
    kind: "access",
    msg:
      place.wheelchair === false
        ? "Entrance is not wheelchair accessible."
        : "Wheelchair access is not confirmed.",
  };
}

export function dayIssues(
  entries: Entry[],
  date: string,
  wheelchair = false,
): Issue[] {
  return entries.flatMap((entry, i) => {
    if (entry.done) return [];
    return [
      openingProblem(entry, date),
      overlapProblem(entry, entries[i - 1]),
      lateProblem(entry),
      wheelchair ? accessProblem(entry) : null,
    ].flatMap((problem) =>
      problem ? [{ entryId: entry.id, ...problem }] : [],
    );
  });
}
