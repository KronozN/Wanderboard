import { fetchFestivals } from "./client";
import { festivalOn } from "./engine/build";
import { withTravelTimes } from "./engine/edit";
import { resolvePlaces } from "./places";
import type { SavedTrip, StoredTrip } from "./storedTrip";
import type { Trip, TripDay } from "./types";

export interface OpenedTrip {
  trip: Trip;
  /** What could not be looked up this time. */
  warnings: string[];
}

type StoredPlan = Pick<StoredTrip, "location" | "radius" | "days">;

/** Adds place details, festivals and estimated travel times to stored days. */
export async function openDays({
  location,
  radius,
  days,
}: StoredPlan): Promise<{ days: TripDay[]; warnings: string[] }> {
  const [places, festivals] = await Promise.all([
    resolvePlaces(
      days.flatMap((day) => day.entries),
      { centre: location, radius },
    ),
    fetchFestivals(location, days[0].date, days[days.length - 1].date),
  ]);
  const opened = days.map(({ date, entries }) => ({
    date,
    entries: entries.map(({ placeId, vibe, ...own }) => ({
      ...own,
      travel: 0, // filled in below
      place: places.get(placeId)!,
    })),
    festivals: festivals.events.filter((festival) =>
      festivalOn(festival, date),
    ),
  }));
  return { days: withTravelTimes(opened), warnings: festivals.warnings };
}

export async function openTrip(saved: SavedTrip): Promise<OpenedTrip> {
  const { days, warnings } = await openDays(saved);
  return { trip: { ...saved, days }, warnings };
}
