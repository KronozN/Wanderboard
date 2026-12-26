import data from "@/data/festivals.json";
import { distanceKm } from "../geo";
import type { Festival } from "../types";
import type { EventsProvider } from "./types";

/** Further away than this is not a day trip. */
const LOCAL_RADIUS_KM = 60;

type CuratedFestival = Festival & { country: string };

// Hand-maintained recurring festivals (data/festivals.json). Add entries per country; dates are approximate.
// Give "at" for a festival held in one place. Leave it out when the whole country celebrates.
export const curated: EventsProvider = {
  name: "curated",
  async between({ country, ...centre }) {
    const events = (data as CuratedFestival[])
      .filter(
        (festival) =>
          festival.country.toLowerCase() === country.toLowerCase() &&
          (!festival.at || distanceKm(centre, festival.at) <= LOCAL_RADIUS_KM),
      )
      .map((festival) => ({ ...festival, source: "Wanderboard's own list" }));
    return { events, warnings: [] };
  },
};
