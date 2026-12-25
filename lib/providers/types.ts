import type { Festival, Forecast, Place } from "../types";
export class ProviderError extends Error { constructor(msg: string, public status = 502) { super(msg); } }
// Swap or add providers here: implement these interfaces and register them in ./index.ts.
export interface PlacesProvider { name: string; nearby(lat: number, lng: number, radiusKm: number): Promise<Place[]>; photoUrl(name: string): Promise<string> }
export interface EventsProvider { name: string; between(where: { lat: number; lng: number; country: string }, from: string, to: string): Promise<Festival[]> }
export interface WeatherProvider { name: string; forecast(lat: number, lng: number): Promise<Forecast> }
