import { distanceKm, type Coordinates } from "../geo";
import { sumBy } from "../list";
import type { Entry, Festival, Pace, Place, TripDay, Vibe } from "../types";
import { DAY_START, dayIssues, newEntry, quality, reflow } from "./schedule";
import { addDays, nextOpening } from "./time";

export const STOPS_PER_DAY: Record<Pace, number> = {
  relaxed: 3,
  balanced: 4,
  intensive: 5,
};

/** Outranks any quality score, so must-see places come first. */
const MUST_SEE_BONUS = 10;
/** Kilometres charged for putting a place on a day it is shut. */
const SHUT_PENALTY_KM = 100;
const MAX_SWAP_PASSES = 20;
const MIN_IMPROVEMENT = 1e-6;
/** How far out of the way, in km, one full point of rating is worth when choosing a meal. */
const KM_PER_RANK_POINT = 5;
const ISSUE_PENALTY = 500;
/** Lunch 11:30–13:30 and dinner 17:30–20:00, in minutes from midnight. */
const MEAL_WINDOWS = [
  [690, 810],
  [1050, 1200],
];

const centroid = (points: Coordinates[]): Coordinates => ({
  lat: sumBy(points, (point) => point.lat) / points.length,
  lng: sumBy(points, (point) => point.lng) / points.length,
});

const opensOn = (place: Place, date: string) =>
  nextOpening(place, date, DAY_START, place.visitMins) !== null;

/** How spread out a day is, plus a penalty for each place shut on that date. */
function groupCost(places: Place[], date: string): number {
  if (!places.length) return 0;
  const centre = centroid(places);
  return sumBy(
    places,
    (place) =>
      distanceKm(centre, place) + (opensOn(place, date) ? 0 : SHUT_PENALTY_KM),
  );
}

/** Orders places so that each one is followed by its nearest remaining neighbour. */
function nearestNeighbourPath(places: Place[]): Place[] {
  const remaining = [...places];
  const path = remaining.splice(0, 1);
  while (remaining.length) {
    const last = path[path.length - 1];
    let nearest = 0;
    remaining.forEach((place, i) => {
      if (distanceKm(last, place) < distanceKm(last, remaining[nearest]))
        nearest = i;
    });
    path.push(...remaining.splice(nearest, 1));
  }
  return path;
}

/** Swaps places between two days, in place, wherever that lowers their cost. */
function improvePair(
  a: Place[],
  b: Place[],
  dateA: string,
  dateB: string,
): boolean {
  const cost = () => groupCost(a, dateA) + groupCost(b, dateB);
  let improved = false;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      const swap = () => {
        [a[i], b[j]] = [b[j], a[i]];
      };
      const before = cost();
      swap();
      if (cost() < before - MIN_IMPROVEMENT) improved = true;
      else swap();
    }
  }
  return improved;
}

/** Splits places into equal-sized, compact days, steering places away from days they are shut. */
function groupByDay(
  places: Place[],
  dates: string[],
  stopsPerDay: number,
): Place[][] {
  const path = nearestNeighbourPath(places);
  const evenSize = Math.max(1, Math.ceil(path.length / dates.length));
  const size = Math.min(stopsPerDay, evenSize);
  const days = dates.map((_, i) => path.slice(i * size, (i + 1) * size));

  let improved = true;
  for (let pass = 0; improved && pass < MAX_SWAP_PASSES; pass++) {
    improved = false;
    for (let a = 0; a < days.length; a++) {
      for (let b = a + 1; b < days.length; b++) {
        if (improvePair(days[a], days[b], dates[a], dates[b])) improved = true;
      }
    }
  }
  return days;
}

function* permutations<T>(items: T[]): Generator<T[]> {
  if (items.length < 2) {
    yield items;
    return;
  }
  for (let i = 0; i < items.length; i++) {
    const others = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const rest of permutations(others)) yield [items[i], ...rest];
  }
}

/** Minutes between a start time and the nearest usual mealtime. */
const mealGap = (start: number) =>
  Math.min(
    ...MEAL_WINDOWS.map(([from, to]) => Math.max(0, from - start, start - to)),
  );

/** Lower is better: little travel, meals at mealtimes, no issues, an early finish. */
function orderCost(entries: Entry[], date: string): number {
  const travelAndMeals = sumBy(
    entries,
    (entry) =>
      entry.travel +
      (entry.place.vibe === "food" ? mealGap(entry.start) / 2 : 0),
  );
  const lastStart = entries.at(-1)?.start ?? 0;
  return (
    travelAndMeals +
    dayIssues(entries, date).length * ISSUE_PENALTY +
    lastStart / 10
  );
}

/** Tries every order of a day (at most 5 stops, so 120) and keeps the most practical one. */
function bestOrder(entries: Entry[], date: string): Entry[] {
  let best = entries;
  let bestCost = Infinity;
  for (const order of permutations(entries)) {
    const day = reflow(order, date);
    const cost = orderCost(day, date);
    if (cost < bestCost) {
      best = day;
      bestCost = cost;
    }
  }
  return best;
}

/** Takes must-see places first, then one vibe at a time so no category fills the trip. */
function chooseStops(
  ranked: Place[],
  count: number,
  mustSee: Set<string>,
): Place[] {
  const chosen = ranked
    .filter((place) => mustSee.has(place.id))
    .slice(0, count);
  const queues = Object.values(
    Object.groupBy(ranked, (place) => place.vibe),
  ) as Place[][];
  for (
    let turn = 0;
    chosen.length < count && queues.some((queue) => queue.length);
    turn++
  ) {
    const place = queues[turn % queues.length].shift();
    if (place && !chosen.includes(place)) chosen.push(place);
  }
  return chosen;
}

/** Adds one meal to each day: the best trade-off between rank and distance from that day's stops. */
function addMeals(
  days: Place[][],
  dates: string[],
  food: Place[],
  rank: (place: Place) => number,
): Place[][] {
  const available = [...food];
  return days.map((stops, i) => {
    const open = available.filter((place) => opensOn(place, dates[i]));
    if (!open.length) return stops;
    const centre = stops.length ? centroid(stops) : null;
    const score = (place: Place) =>
      rank(place) -
      (centre ? distanceKm(centre, place) / KM_PER_RANK_POINT : 0);
    const meal = open.reduce((best, place) =>
      score(place) > score(best) ? place : best,
    );
    available.splice(available.indexOf(meal), 1);
    return [...stops, meal];
  });
}

export interface BuildOptions {
  start: string;
  days: number;
  pace: Pace;
  vibes: Vibe[];
  wheelchair: boolean;
  /** Ids of places to put first, whatever their vibe. */
  mustSee?: Set<string>;
  festivals: Festival[];
}

export function buildDays(places: Place[], options: BuildOptions): TripDay[] {
  const { vibes, wheelchair, festivals, mustSee = new Set<string>() } = options;
  const dates = Array.from({ length: options.days }, (_, i) =>
    addDays(options.start, i),
  );
  const rank = (place: Place) =>
    quality(place) + (mustSee.has(place.id) ? MUST_SEE_BONUS : 0);
  const isEligible = (place: Place) =>
    !place.closed &&
    (!vibes.length || vibes.includes(place.vibe) || mustSee.has(place.id)) &&
    (!wheelchair || place.wheelchair === true) &&
    dates.some((date) => opensOn(place, date));

  const pool = places.filter(isEligible).sort((a, b) => rank(b) - rank(a));
  const sights = pool.filter((place) => place.vibe !== "food");
  const food = pool.filter((place) => place.vibe === "food");

  // One meal a day, the rest sights. With only one kind available, it fills every slot.
  const stopsPerDay = STOPS_PER_DAY[options.pace];
  const reservesMeal = sights.length > 0 && food.length > 0;
  const count = options.days * (reservesMeal ? stopsPerDay - 1 : stopsPerDay);
  const chosen = chooseStops(sights.length ? sights : food, count, mustSee);

  const stops = groupByDay(chosen, dates, stopsPerDay);
  const groups = reservesMeal ? addMeals(stops, dates, food, rank) : stops;

  return dates.map((date, i) => ({
    date,
    entries: bestOrder(groups[i].map(newEntry), date),
    festivals: festivals.filter((festival) => festivalOn(festival, date)),
  }));
}

export function festivalOn(festival: Festival, date: string): boolean {
  const { from, to, recurring } = festival;
  if (!recurring) return date >= from && date <= to;
  const monthDay = date.slice(5);
  const spansNewYear = from > to;
  return spansNewYear
    ? monthDay >= from || monthDay <= to
    : monthDay >= from && monthDay <= to;
}
