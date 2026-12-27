import type { Coordinates } from "../geo";
import type { PlaceDetails } from "../placeDetails";
import type { EventSearch, Forecast, PlaceSearch } from "../types";

// Swap or add providers here: implement these interfaces and register them in ./index.ts.
export interface PlacesProvider {
  name: string;
  nearby(centre: Coordinates, radiusKm: number): Promise<PlaceSearch>;
  /** Looks places up by id. Leaves out any that no longer exist. */
  details(ids: string[]): Promise<PlaceDetails[]>;
  photoUrl(name: string): Promise<string>;
}
export interface EventsProvider {
  name: string;
  between(
    where: Coordinates & { country: string },
    from: string,
    to: string,
  ): Promise<EventSearch>;
}
export interface WeatherProvider {
  name: string;
  forecast(where: Coordinates): Promise<Forecast>;
}
