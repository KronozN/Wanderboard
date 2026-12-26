import { styledCost, tripCost } from "../cost";
import { formatNumber } from "../format";
import { distanceKm } from "../geo";
import { sumBy } from "../list";
import type {
  Entry,
  Forecast,
  HourWeather,
  Place,
  Trip,
  TripDay,
} from "../types";
import {
  dayIssues,
  newEntry,
  quality,
  reflow,
  travelMins,
  type Issue,
} from "./schedule";
import { hhmm, isOpen } from "./time";
import { hasSevereGusts, hoursDuring, isSevere, isWet } from "./weather";

/** An option's score is the weighted sum of its parts. Every part is 0–1 and the weights sum to 1. */
export const WEIGHTS = {
  preference: 0.25,
  rating: 0.2,
  distance: 0.25,
  cost: 0.1,
  time: 0.1,
  variety: 0.1,
};
type ScoreParts = Record<keyof typeof WEIGHTS, number>;

const MAX_OPTIONS = 3;
/** Search results can sit just outside the trip radius. */
const RADIUS_TOLERANCE = 1.1;
const FAR_TRAVEL_MINUTES = 60;
const BIG_SHIFT_MINUTES = 120;
const WELL_REVIEWED = 500;

export type Trigger = "rain" | "severe" | "closure" | "hours";
export interface Affected {
  dayIndex: number;
  entry: Entry;
  trigger: Trigger;
  reason: string;
  isProtected: boolean;
}
export interface Option {
  place: Place;
  score: number;
  confidence: number;
  costDelta: number;
  travelDelta: number;
  why: string[];
}
export interface Change extends Affected {
  id: string;
  options: Option[];
}
export interface Unresolved extends Affected {
  note: string;
}
export interface Proposal {
  baseRev: number;
  createdAt: string;
  sources: string[];
  changes: Change[];
  unresolved: Unresolved[];
}
/** Maps a change id to the id of the chosen place. */
export type Picks = Record<string, string>;

export const isWeatherTrigger = (trigger: Trigger) =>
  trigger === "rain" || trigger === "severe";

const isProtected = (entry: Entry) =>
  entry.lockedAt !== undefined || !!entry.booking;

type Disruption = Pick<Affected, "trigger" | "reason">;

function closureDisruption(entry: Entry, issues: Issue[]): Disruption | null {
  const issue = issues.find(
    ({ entryId, kind }) =>
      entryId === entry.id && (kind === "reported" || kind === "closed"),
  );
  if (!issue) return null;
  return {
    trigger: issue.kind === "reported" ? "closure" : "hours",
    reason: issue.msg,
  };
}

function weatherDisruption(
  entry: Entry,
  forecast: HourWeather[],
): Disruption | null {
  const { exposure } = entry.place;
  const hours = hoursDuring(forecast, entry);

  const severeHour = hours.find(isSevere);
  if (severeHour && exposure !== "indoor") {
    const hazard = hasSevereGusts(severeHour)
      ? `Gusts up to ${Math.round(severeHour.gust)} km/h`
      : "Thunderstorms";
    return {
      trigger: "severe",
      reason: `${hazard} forecast around ${hhmm(severeHour.h * 60)}.`,
    };
  }

  const wetHours = hours.filter(isWet);
  if (wetHours.length && exposure === "outdoor") {
    const chance = Math.max(...wetHours.map((hour) => hour.prob));
    return {
      trigger: "rain",
      reason: `${chance}% chance of rain around ${hhmm(wetHours[0].h * 60)}, and this is outdoors.`,
    };
  }
  return null;
}

/** Finds activities that no longer work. Changes nothing. */
export function findAffected(
  trip: Trip,
  forecast: Forecast | null,
  today: string,
): Affected[] {
  return trip.days.flatMap((day, dayIndex) => {
    if (day.date < today) return [];
    const issues = dayIssues(day.entries, day.date);
    const hours = forecast?.days[day.date] ?? [];
    return day.entries.flatMap((entry) => {
      if (entry.done) return [];
      const disruption =
        closureDisruption(entry, issues) ?? weatherDisruption(entry, hours);
      if (!disruption) return [];
      return [
        { dayIndex, entry, isProtected: isProtected(entry), ...disruption },
      ];
    });
  });
}

/** Problems in `after` that were not already in `before`. */
function newIssues(
  before: Entry[],
  after: Entry[],
  date: string,
  wheelchair: boolean,
): Issue[] {
  const key = (issue: Issue) => `${issue.entryId}:${issue.kind}`;
  const known = new Set(dayIssues(before, date, wheelchair).map(key));
  return dayIssues(after, date, wheelchair).filter(
    (issue) => !known.has(key(issue)),
  );
}

/** Replaces one entry's place and re-times the day. Notes stay with the slot; the old place's flags do not. */
const swapPlace = (day: TripDay, entryId: string, place: Place): Entry[] =>
  reflow(
    day.entries.map((entry) =>
      entry.id === entryId
        ? { ...newEntry(place), id: entry.id, notes: entry.notes }
        : entry,
    ),
    day.date,
  );

const replaceInDays = (
  days: TripDay[],
  { dayIndex, entry }: Affected,
  place: Place,
): TripDay[] =>
  days.map((day, i) =>
    i === dayIndex ? { ...day, entries: swapPlace(day, entry.id, place) } : day,
  );

/** Requirements that do not depend on when the visit happens. */
function suitsTrip(trip: Trip, { trigger }: Affected, place: Place): boolean {
  if (place.closed) return false;
  if (distanceKm(trip.location, place) > trip.radius * RADIUS_TOLERANCE)
    return false;
  if (trip.wheelchair && place.wheelchair !== true) return false;
  return !isWeatherTrigger(trigger) || place.exposure === "indoor";
}

const exceedsBudget = (trip: Trip, days: TripDay[], costDelta: number) =>
  trip.budget !== undefined &&
  costDelta > 0 &&
  tripCost(days, trip.style) + costDelta > trip.budget;

function scoreParts(
  trip: Trip,
  original: Entry,
  replacement: Entry,
  others: Entry[],
): ScoreParts {
  const { place } = replacement;
  const isPreferred = trip.vibes.length
    ? trip.vibes.includes(place.vibe)
    : place.vibe === original.place.vibe;
  const detour = travelMins(original.place, place);
  const shift = Math.abs(replacement.start - original.start);
  return {
    preference: isPreferred ? 1 : 0.4,
    rating: quality(place),
    distance: 1 - Math.min(1, detour / FAR_TRAVEL_MINUTES),
    cost: place.priceLevel === undefined ? 0.5 : 1 - place.priceLevel / 4,
    time: 1 - Math.min(1, shift / BIG_SHIFT_MINUTES),
    variety: others.some((entry) => entry.place.vibe === place.vibe) ? 0.3 : 1,
  };
}

const weightedScore = (parts: ScoreParts) =>
  sumBy(
    Object.keys(WEIGHTS) as (keyof ScoreParts)[],
    (part) => WEIGHTS[part] * parts[part],
  );

/** How much of the data behind an option is published, on 0–1. */
function dataConfidence(place: Place): number {
  const hours = 1; // options with unpublished hours are rejected earlier
  const price = place.priceLevel !== undefined ? 1 : 0;
  const reviews = Math.min(1, place.reviews / WELL_REVIEWED);
  return (hours + price + reviews) / 3;
}

function explain(affected: Affected, { place, start, dur }: Entry): string[] {
  const visit = `for your whole visit (${hhmm(start)}–${hhmm(start + dur)})`;
  const detour = travelMins(affected.entry.place, place);
  return [
    ...(isWeatherTrigger(affected.trigger)
      ? ["Indoors", `open ${visit}`]
      : [`Open ${visit}`]),
    `about ${detour} min from the original stop`,
    `rated ${place.rating.toFixed(1)} from ${formatNumber(place.reviews)} Google reviews`,
  ];
}

/** Returns null when the candidate breaks a hard constraint. */
function evaluate(
  trip: Trip,
  days: TripDay[],
  affected: Affected,
  place: Place,
): Option | null {
  if (!suitsTrip(trip, affected, place)) return null;

  const day = days[affected.dayIndex];
  const index = day.entries.findIndex(
    (entry) => entry.id === affected.entry.id,
  );
  const entries = swapPlace(day, affected.entry.id, place);
  const replacement = entries[index];
  const end = replacement.start + replacement.dur;
  // Unpublished hours are not good enough here.
  if (isOpen(place, day.date, replacement.start, end) !== true) return null;
  if (newIssues(day.entries, entries, day.date, trip.wheelchair).length)
    return null;

  const costDelta =
    styledCost(place, trip.style) -
    styledCost(affected.entry.place, trip.style);
  if (exceedsBudget(trip, days, costDelta)) return null;

  const others = day.entries.filter((_, i) => i !== index);
  const parts = scoreParts(trip, affected.entry, replacement, others);
  const confidence = dataConfidence(place);
  const travel = (list: Entry[]) => sumBy(list, (entry) => entry.travel);
  return {
    place,
    confidence,
    score: weightedScore(parts) * (0.7 + 0.3 * confidence),
    costDelta,
    travelDelta: travel(entries) - travel(day.entries),
    why: explain(affected, replacement),
  };
}

/** Builds a proposal for the traveller to review. Never mutates the trip. */
export function propose(
  trip: Trip,
  affected: Affected[],
  candidates: Place[],
  sources: string[],
): Proposal {
  let days = trip.days;
  const usedIds = new Set(
    trip.days.flatMap((day) => day.entries.map((entry) => entry.place.id)),
  );
  const changes: Change[] = [];
  const unresolved: Unresolved[] = [];

  for (const item of affected) {
    if (item.isProtected) {
      unresolved.push({
        ...item,
        note: "It's locked or booked, so it stays. Unlock it to see alternatives.",
      });
      continue;
    }

    // A meal is only swapped for a meal, a sight for a sight.
    const isMeal = item.entry.place.vibe === "food";
    const options = candidates
      .filter(
        (place) => !usedIds.has(place.id) && (place.vibe === "food") === isMeal,
      )
      .flatMap((place) => evaluate(trip, days, item, place) ?? [])
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_OPTIONS);
    if (!options.length) {
      unresolved.push({
        ...item,
        note: "No alternative nearby passes every check.",
      });
      continue;
    }

    options.forEach((option) => usedIds.add(option.place.id));
    // Later changes are judged against earlier ones.
    days = replaceInDays(days, item, options[0].place);
    changes.push({ ...item, id: item.entry.id, options });
  }

  return {
    baseRev: trip.rev,
    createdAt: new Date().toISOString(),
    sources,
    changes,
    unresolved,
  };
}

export type ApplyResult =
  { ok: true; trip: Trip } | { ok: false; error: string };
const refuse = (error: string): ApplyResult => ({ ok: false, error });

/** Describes the first problem the new days would introduce, if any. */
function findClash(trip: Trip, days: TripDay[]): string | null {
  for (const [i, day] of days.entries()) {
    const [issue] = newIssues(
      trip.days[i].entries,
      day.entries,
      day.date,
      trip.wheelchair,
    );
    if (!issue) continue;
    const name = day.entries.find((entry) => entry.id === issue.entryId)?.place
      .name;
    return `That combination creates a clash on day ${i + 1}: ${name}. ${issue.msg}`;
  }
  return null;
}

/** A trip that was already over budget may stay there, but not get dearer. */
function goesOverBudget(trip: Trip, days: TripDay[]): boolean {
  if (trip.budget === undefined) return false;
  const limit = Math.max(trip.budget, tripCost(trip.days, trip.style));
  return tripCost(days, trip.style) > limit;
}

/** Applies approved changes only. */
export function applyProposal(
  trip: Trip,
  proposal: Proposal,
  picks: Picks,
): ApplyResult {
  if (trip.rev !== proposal.baseRev)
    return refuse(
      "The trip changed after these suggestions were made. Check again for fresh ones.",
    );

  const accepted = proposal.changes.filter((change) => change.id in picks);
  if (!accepted.length) return refuse("Choose at least one change to accept.");

  let days = trip.days;
  for (const change of accepted) {
    const option = change.options.find(
      ({ place }) => place.id === picks[change.id],
    );
    const current = trip.days[change.dayIndex]?.entries.find(
      (entry) => entry.id === change.entry.id,
    );
    if (!option || !current || isProtected(current) || current.done)
      return refuse("One of these activities can no longer be changed.");
    days = replaceInDays(days, change, option.place);
  }

  const clash = findClash(trip, days);
  if (clash) return refuse(clash);
  if (goesOverBudget(trip, days))
    return refuse("That combination goes over your budget.");

  const count = accepted.length;
  const label = `Before ${count} accepted ${count === 1 ? "change" : "changes"}`;
  return { ok: true, trip: withVersion(trip, days, label) };
}

/** Replaces the trip's days, keeping the current ones in its history. */
function withVersion(trip: Trip, days: TripDay[], label: string): Trip {
  const version = {
    rev: trip.rev,
    at: new Date().toISOString(),
    label,
    days: trip.days,
  };
  return { ...trip, days, history: [...trip.history, version] };
}

export function restoreVersion(trip: Trip, index: number): Trip {
  const version = trip.history[index];
  return version
    ? withVersion(trip, version.days, "Before restoring an earlier plan")
    : trip;
}
