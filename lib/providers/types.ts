import type { DisruptionSearch } from "../disruption";
import type { Coordinates } from "../geo";
import type { PlaceDetails } from "../placeDetails";
import type { Leg, Route } from "../route";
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
export interface RoutesProvider {
  name: string;
  /** null when there is no way to get there. */
  route(leg: Leg): Promise<Route | null>;
}
export interface DisruptionsProvider {
  name: string;
  /** Problems on public transport around a point. No sources means the area isn't covered. */
  near(where: Coordinates): Promise<DisruptionSearch>;
}
