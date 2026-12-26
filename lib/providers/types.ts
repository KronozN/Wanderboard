import type { Coordinates } from "../geo";
import type { Festival, Forecast, Place } from "../types";

/** An error whose message can be shown to the user, with the HTTP status to send. */
export class ProviderError extends Error {
  constructor(
    message: string,
    public status = 502,
  ) {
    super(message);
  }
}

// Swap or add providers here: implement these interfaces and register them in ./index.ts.
export interface PlacesProvider {
  name: string;
  nearby(centre: Coordinates, radiusKm: number): Promise<Place[]>;
  photoUrl(name: string): Promise<string>;
}
export interface EventsProvider {
  name: string;
  between(
    where: Coordinates & { country: string },
    from: string,
    to: string,
  ): Promise<Festival[]>;
}
export interface WeatherProvider {
  name: string;
  forecast(where: Coordinates): Promise<Forecast>;
}
