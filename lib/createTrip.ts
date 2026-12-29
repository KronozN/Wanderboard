import type { Style } from "./cost";
import { buildDays } from "./engine/build";
import { tasteFrom } from "./engine/taste";
import { plural, shortPlaceName } from "./format";
import type { ParsedQuery } from "./parseQuery";
import type { PlaceFeedback } from "./storedTrip";
import type { Location, Pace, Place, Trip, Vibe } from "./types";

export interface PlanOptions {
  start: string;
  days: number;
  pace: Pace;
  style: Style;
  travellers: number;
  /** US$ for the whole group, as typed. Empty, zero or invalid means no budget. */
  budget: string;
}

export const DEFAULT_PLAN: PlanOptions = {
  start: "",
  days: 3,
  pace: "balanced",
  style: "comfort",
  travellers: 1,
  budget: "",
};

/** The plan details mentioned in a search phrase. Anything left out keeps its current value. */
export function planFromQuery(query: ParsedQuery): Partial<PlanOptions> {
  const { days, travellers, budget, style } = query;
  return {
    ...(days && { days }),
    ...(travellers && { travellers }),
    ...(budget && { budget: String(budget) }),
    ...(style && { style }),
  };
}

/** Per person, or undefined when no budget was given. */
export function budgetPerPerson({
  budget,
  travellers,
}: Pick<PlanOptions, "budget" | "travellers">) {
  const total = Number(budget);
  return total > 0 ? total / travellers : undefined;
}

export interface TripRequest {
  location: Location;
  radius: number;
  places: Place[];
  vibes: Vibe[];
  wheelchair: boolean;
  savedIds: Set<string>;
  feedback: PlaceFeedback[];
  plan: PlanOptions;
  planNotes: string[];
}

/** Returns null when no place fits the request. */
export function createTrip(request: TripRequest): Trip | null {
  const { location, radius, vibes, wheelchair, plan } = request;
  const { start, days, pace, style, travellers } = plan;
  const plannedDays = buildDays(request.places, {
    start,
    days,
    pace,
    vibes,
    wheelchair,
    mustSee: request.savedIds,
    taste: tasteFrom(request.feedback),
  });
  if (!plannedDays.some((day) => day.entries.length)) return null;

  return {
    id: crypto.randomUUID(),
    name: `${plural(days, "day")} in ${shortPlaceName(location.label)}`,
    location,
    radius,
    style,
    pace,
    vibes,
    wheelchair,
    travellers,
    budget: budgetPerPerson(plan),
    planNotes: request.planNotes,
    days: plannedDays,
    rev: 1,
    updatedAt: new Date().toISOString(),
    versions: [],
  };
}
