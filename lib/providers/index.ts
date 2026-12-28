import { curated } from "./curated";
import { google } from "./google";
import { googleRoutes } from "./googleRoutes";
import { openMeteo } from "./openmeteo";
import { ticketmaster } from "./ticketmaster";
import type {
  EventsProvider,
  PlacesProvider,
  RoutesProvider,
  WeatherProvider,
} from "./types";

export const placesProvider: PlacesProvider = google;
export const eventProviders: EventsProvider[] = [curated, ticketmaster];
export const weatherProvider: WeatherProvider = openMeteo;
export const routesProvider: RoutesProvider = googleRoutes;
