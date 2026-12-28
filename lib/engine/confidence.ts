import type { Forecast, Place, TripDay } from "../types";
import { tripLength } from "./time";

export type Confidence = "high" | "medium" | "low";

const WELL_REVIEWED = 500;
/** Forecasts get less reliable with every day ahead. */
const FORECAST_DAYS_AHEAD = { high: 3, medium: 7 };
const MS_PER_HOUR = 60 * 60 * 1000;
/** Forecasts are updated several times a day, and place details rarely change within one. */
const MAX_AGE_HOURS = { forecast: 6, place: 24 };

/** How much of what we rely on is published for a place, on 0–1. */
export function placeScore({ hours, priceLevel, reviews }: Place): number {
  const parts = [
    hours ? 1 : 0,
    priceLevel !== undefined ? 1 : 0,
    Math.min(1, reviews / WELL_REVIEWED),
  ];
  return parts.reduce((sum, part) => sum + part) / parts.length;
}

export function confidenceOf(score: number): Confidence {
  if (score > 0.8) return "high";
  if (score > 0.5) return "medium";
  return "low";
}

/** How far to trust a forecast for `date`, made today. */
export function forecastConfidence(date: string, today: string): Confidence {
  const daysAhead = tripLength(today, date) - 1;
  if (daysAhead <= FORECAST_DAYS_AHEAD.high) return "high";
  return daysAhead <= FORECAST_DAYS_AHEAD.medium ? "medium" : "low";
}

/** Whether anything shown for the trip was looked up too long ago to rely on. */
export function isOutOfDate(
  days: TripDay[],
  forecast: Forecast | null,
  now: number,
): boolean {
  const isOlder = (iso: string, hours: number) =>
    now - Date.parse(iso) > hours * MS_PER_HOUR;
  return (
    (forecast !== null &&
      isOlder(forecast.fetchedAt, MAX_AGE_HOURS.forecast)) ||
    days.some(({ entries }) =>
      entries.some(({ place }) =>
        isOlder(place.fetchedAt, MAX_AGE_HOURS.place),
      ),
    )
  );
}
