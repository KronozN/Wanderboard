import data from "@/data/festivals.json";
import type { Festival } from "../types";
import type { EventsProvider } from "./types";

type CuratedFestival = Festival & { country: string };

// Hand-maintained recurring festivals (data/festivals.json). Add entries per country; dates are approximate.
export const curated: EventsProvider = {
  name: "curated",
  async between({ country }) {
    return (data as CuratedFestival[])
      .filter(
        (festival) => festival.country.toLowerCase() === country.toLowerCase(),
      )
      .map((festival) => ({ ...festival, source: "Wanderboard's own list" }));
  },
};
