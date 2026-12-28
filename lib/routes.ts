import { fetchRoutes } from "./client";
import { travelMins, usualMode } from "./engine/schedule";
import { addDays } from "./engine/time";
import {
  LEGS_PER_REQUEST,
  type Leg,
  type Route,
  type RouteResult,
} from "./route";
import { toMoment } from "./timeZone";
import type { Place, Trip } from "./types";

// Travel times for this tab, kept in memory only: Google doesn't allow them to be stored, and each lookup is billed.

const FRESH_MS = 60 * 60 * 1000;
const DAYS_PER_WEEK = 7;
/** Google has public transport times for 100 days. This leaves room for time zones. */
const MAX_DAYS_AHEAD = 98;

const cache = new Map<string, { result: Promise<RouteResult>; at: number }>();

export interface PlannedLeg extends Leg {
  /** The same places on another day are another leg, because timetables differ. */
  key: string;
  /** ISO time of the journey itself, even when `departure` uses an earlier timetable. */
  travelAt: string;
}

export const legKey = (from: Place, to: Place, date: string) =>
  [date, from.id, to.id].join("|");

/** The day whose timetable is used. Too far ahead, that is the same weekday, sooner. */
export function timetableDate(date: string, today: string): string {
  const latest = addDays(today, MAX_DAYS_AHEAD);
  let result = date;
  while (result > latest) result = addDays(result, -DAYS_PER_WEEK);
  return result;
}

/** The legs still to be travelled. Closed places are left out: they need swapping, not a route. */
export function legsOf(trip: Trip, today: string, timeZone?: string) {
  const { lng } = trip.location;
  return trip.days
    .filter(({ date }) => date >= today)
    .flatMap(({ date, entries }) =>
      entries.slice(1).flatMap((entry, i): PlannedLeg[] => {
        const previous = entries[i];
        const leavesAt = previous.start + previous.dur;
        const zone = { timeZone, lng };
        const [from, to] = [previous.place, entry.place];
        if (entry.done || from.closed || to.closed || from.id === to.id)
          return [];
        return [
          {
            key: legKey(from, to, date),
            from: from.id,
            to: to.id,
            mode: usualMode(from, to),
            departure: toMoment(timetableDate(date, today), leavesAt, zone),
            travelAt: toMoment(date, leavesAt, zone),
          },
        ];
      }),
    );
}

function lookUp(legs: PlannedLeg[]): void {
  const results = fetchRoutes(
    legs.map(({ from, to, mode, departure }) => ({
      from,
      to,
      mode,
      departure,
    })),
  ).catch(() => legs.map((): RouteResult => "failed"));
  legs.forEach(({ key }, i) => {
    const result = results.then((all) => {
      // Not kept, so that it is tried again the next time.
      if (all[i] === "failed") cache.delete(key);
      return all[i];
    });
    cache.set(key, { result, at: Date.now() });
  });
}

/** Finds the route of each leg, by its key. Asks only for legs this tab doesn't know yet. */
export async function resolveRoutes(
  legs: PlannedLeg[],
): Promise<Map<string, RouteResult>> {
  const isKnown = ({ key }: PlannedLeg) => {
    const known = cache.get(key);
    return known !== undefined && Date.now() - known.at < FRESH_MS;
  };
  const unknown = [
    ...new Map(
      legs.filter((leg) => !isKnown(leg)).map((leg) => [leg.key, leg]),
    ).values(),
  ];
  for (let i = 0; i < unknown.length; i += LEGS_PER_REQUEST)
    lookUp(unknown.slice(i, i + LEGS_PER_REQUEST));

  return new Map(
    await Promise.all(
      legs.map(async ({ key }) => [key, await cache.get(key)!.result] as const),
    ),
  );
}

export const isRoute = (result?: RouteResult): result is Route =>
  typeof result === "object";

/** Travel times from the routes found so far, and our own estimate for the rest. */
export const travelTimeFrom =
  (routes: Map<string, RouteResult>) =>
  (from: Place, to: Place, date: string): number => {
    const route = routes.get(legKey(from, to, date));
    return isRoute(route) ? route.minutes : travelMins(from, to);
  };
