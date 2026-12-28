import { fetchFestivals } from "./client";
import { festivalOn } from "./engine/build";
import { withTravelTimes } from "./engine/edit";
import { resolvePlaces } from "./places";
import type { SavedTrip } from "./storedTrip";
import type { Trip } from "./types";

export interface OpenedTrip {
  trip: Trip;
  /** What could not be looked up this time. */
  warnings: string[];
}

/** Adds place details and festivals to a stored trip. */
export async function openTrip(saved: SavedTrip): Promise<OpenedTrip> {
  const { location, radius, days } = saved;
  const [places, festivals] = await Promise.all([
    resolvePlaces(
      days.flatMap((day) => day.entries),
      { centre: location, radius },
    ),
    fetchFestivals(location, days[0].date, days[days.length - 1].date),
  ]);
  const trip = {
    ...saved,
    days: withTravelTimes(
      days.map(({ date, entries }) => ({
        date,
        entries: entries.map(({ placeId, vibe, ...own }) => ({
          ...own,
          travel: 0, // filled in below
          place: places.get(placeId)!,
        })),
        festivals: festivals.events.filter((festival) =>
          festivalOn(festival, date),
        ),
      })),
    ),
  };
  return { trip, warnings: festivals.warnings };
}
