import type { Style } from "./cost";
import { buildDays } from "./engine/build";
import { shortPlaceName } from "./format";
import type { Festival, Location, Pace, Place, Trip, Vibe } from "./types";

export interface PlanOptions {
  start: string;
  days: number;
  pace: Pace;
  style: Style;
  /** As typed. Empty, zero or invalid means no budget. */
  budget: string;
}

export interface TripRequest {
  location: Location;
  radius: number;
  places: Place[];
  vibes: Vibe[];
  wheelchair: boolean;
  savedIds: Set<string>;
  plan: PlanOptions;
  festivals: Festival[];
}

/** Returns null when no place fits the request. */
export function createTrip(request: TripRequest): Trip | null {
  const { location, radius, vibes, wheelchair, plan } = request;
  const { start, days, pace, style } = plan;
  const plannedDays = buildDays(request.places, {
    start,
    days,
    pace,
    vibes,
    wheelchair,
    mustSee: request.savedIds,
    festivals: request.festivals,
  });
  if (!plannedDays.some((day) => day.entries.length)) return null;

  const budget = Number(plan.budget);
  return {
    id: crypto.randomUUID(),
    name: `${days} ${days === 1 ? "day" : "days"} in ${shortPlaceName(location.label)}`,
    location,
    radius,
    style,
    pace,
    vibes,
    wheelchair,
    budget: budget > 0 ? budget : undefined,
    days: plannedDays,
    rev: 1,
    updatedAt: new Date().toISOString(),
    history: [],
  };
}
