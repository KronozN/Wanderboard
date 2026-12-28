import { curated } from "./curated";
import { google } from "./google";
import { googleRoutes } from "./googleRoutes";
import { gtfsAlerts } from "./gtfsAlerts";
import { openMeteo } from "./openmeteo";
import { ticketmaster } from "./ticketmaster";
import type {
  DisruptionsProvider,
  EventsProvider,
  PlacesProvider,
  RoutesProvider,
  WeatherProvider,
} from "./types";

export const placesProvider: PlacesProvider = google;
export const eventProviders: EventsProvider[] = [curated, ticketmaster];
export const weatherProvider: WeatherProvider = openMeteo;
export const routesProvider: RoutesProvider = googleRoutes;
export const disruptionsProvider: DisruptionsProvider = gtfsAlerts;
