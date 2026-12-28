import { sumBy } from "./list";
import type { Place, Trip, TripDay } from "./types";

export const STYLE = {
  budget: { label: "Budget", multiplier: 0.6 },
  comfort: { label: "Comfort", multiplier: 1 },
  luxury: { label: "Luxury", multiplier: 2.2 },
};
export type Style = keyof typeof STYLE;
export const STYLES = Object.keys(STYLE) as Style[];

/** USD per activity, indexed by Google's price level. */
const COST_BY_PRICE_LEVEL = [0, 8, 20, 45, 90];
/** USD per activity when no price level is published. */
const COST_BY_VIBE = { food: 15, nature: 5, culture: 10, city: 15 };
/** USD per day for meals, local transport and shared lodging. Tune this. */
const DAILY_BASE = 65;

/** USD, before the style multiplier. */
export const placeCost = (place: Place) =>
  place.priceLevel !== undefined
    ? COST_BY_PRICE_LEVEL[place.priceLevel]
    : COST_BY_VIBE[place.vibe];

export const styledCost = (place: Place, style: Style) =>
  Math.round(placeCost(place) * STYLE[style].multiplier);

/** Per person. */
export const dayCost = (day: TripDay, style: Style) =>
  Math.round(
    (DAILY_BASE + sumBy(day.entries, (entry) => placeCost(entry.place))) *
      STYLE[style].multiplier,
  );

/** Per person. */
export const tripCost = (days: TripDay[], style: Style) =>
  sumBy(days, (day) => dayCost(day, style));

/** How many stops have a price level from Google. The others use typical prices. */
export function pricedStops(days: TripDay[]) {
  const stops = days.flatMap(({ entries }) => entries);
  const priced = stops.filter(({ place }) => place.priceLevel !== undefined);
  return { priced: priced.length, total: stops.length };
}

/** For everyone travelling. */
export const groupCost = ({ days, style, travellers }: Trip) =>
  tripCost(days, style) * travellers;

/** For everyone travelling. undefined when no budget was given. */
export const groupBudget = ({ budget, travellers }: Trip) =>
  budget === undefined ? undefined : Math.round(budget * travellers);

/** The least one person can spend in a day, when every stop is free. */
export const minDayCost = (style: Style) =>
  Math.round(DAILY_BASE * STYLE[style].multiplier);
