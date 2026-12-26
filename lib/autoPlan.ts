import { minDayCost, placeCost, STYLE, tripCost, type Style } from "./cost";
import {
  budgetPerPerson,
  createTrip,
  type PlanOptions,
  type TripRequest,
} from "./createTrip";
import type { Trip } from "./types";

/** "auto" picks the most comfortable style the budget covers. */
export type StyleChoice = Style | "auto";
export type AutoPlanOptions = Omit<PlanOptions, "style"> & {
  style: StyleChoice;
};
export type AutoPlanRequest = Omit<TripRequest, "plan"> & {
  plan: AutoPlanOptions;
};

export type AutoPlanResult =
  | { kind: "ready"; trip: Trip }
  | {
      kind: "overBudget";
      /** The cheapest plan found. It still costs more than the budget. */
      cheapest: Trip;
      /** The longest shorter trip that fits the budget, if there is one. */
      shorter: Trip | null;
    }
  | { kind: "noPlaces" };

const STYLES_BY_COMFORT: Style[] = ["luxury", "comfort", "budget"];
const DEFAULT_STYLE: Style = "comfort";
/** Upper limits on the cost of a stop, tried in turn when the best places are too dear. */
const STOP_COST_LIMITS = [20, 10, 5, 0];

const perPerson = (trip: Trip) => tripCost(trip.days, trip.style);

function buildTrip(
  request: AutoPlanRequest,
  style: Style,
  notes: string[] = [],
): Trip | null {
  return createTrip({
    ...request,
    plan: { ...request.plan, style },
    planNotes: [...notes, ...request.planNotes],
  });
}

function styleNote(style: Style): string {
  return `${STYLE[style].label} style is the most comfortable your budget covers.`;
}

/** The best places first, in the most comfortable style that fits. */
function planWithBestPlaces(
  request: AutoPlanRequest,
  styles: Style[],
  limit: number,
): Trip | null {
  for (const style of styles) {
    const notes = request.plan.style === "auto" ? [styleNote(style)] : [];
    const trip = buildTrip(request, style, notes);
    if (trip && perPerson(trip) <= limit) return trip;
  }
  return null;
}

/** Plans from ever cheaper places, dearest first. Skips plans that leave a day empty. */
function planWithCheaperPlaces(request: AutoPlanRequest, style: Style): Trip[] {
  return STOP_COST_LIMITS.flatMap((maxCost) => {
    const places = request.places.filter(
      (place) => placeCost(place) <= maxCost,
    );
    const trip = buildTrip({ ...request, places }, style, [
      `${STYLE[style].label} style, without the pricier places, to stay within your budget.`,
    ]);
    return trip?.days.every((day) => day.entries.length) ? [trip] : [];
  });
}

const cheapestOf = (trips: Trip[]) =>
  trips.reduce((best, trip) =>
    perPerson(trip) < perPerson(best) ? trip : best,
  );

/** Searches for one trip length only. */
function planLength(
  request: AutoPlanRequest,
  styles: Style[],
  limit: number,
): { fitting: Trip | null; cheapest: Trip | null } {
  const cheapestStyle = styles[styles.length - 1];
  const best = planWithBestPlaces(request, styles, limit);
  if (best) return { fitting: best, cheapest: best };

  const fallback = buildTrip(request, cheapestStyle);
  if (!fallback) return { fitting: null, cheapest: null };
  const cheaper = planWithCheaperPlaces(request, cheapestStyle);
  return {
    fitting: cheaper.find((trip) => perPerson(trip) <= limit) ?? null,
    cheapest: cheapestOf([fallback, ...cheaper]),
  };
}

function planShorterTrip(
  request: AutoPlanRequest,
  styles: Style[],
  limit: number,
): Trip | null {
  const mostDays = Math.floor(limit / minDayCost(styles[styles.length - 1]));
  for (let days = Math.min(request.plan.days - 1, mostDays); days > 0; days--) {
    const shorter = { ...request, plan: { ...request.plan, days } };
    const { fitting } = planLength(shorter, styles, limit);
    if (fitting) return fitting;
  }
  return null;
}

/** Builds the best itinerary the request allows, or explains what stops it. */
export function autoPlan(request: AutoPlanRequest): AutoPlanResult {
  const { style } = request.plan;
  const limit = budgetPerPerson(request.plan);
  if (limit === undefined) {
    const trip = buildTrip(request, style === "auto" ? DEFAULT_STYLE : style);
    return trip ? { kind: "ready", trip } : { kind: "noPlaces" };
  }

  const styles = style === "auto" ? STYLES_BY_COMFORT : [style];
  const { fitting, cheapest } = planLength(request, styles, limit);
  if (fitting) return { kind: "ready", trip: fitting };
  if (!cheapest) return { kind: "noPlaces" };
  return {
    kind: "overBudget",
    // Its notes say it fits the budget, which it does not.
    cheapest: { ...cheapest, planNotes: request.planNotes },
    shorter: planShorterTrip(request, styles, limit),
  };
}
