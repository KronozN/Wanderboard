import type { Ride } from "./disruption";
import type { StoredEntry } from "./storedTrip";

/** What we ask for. Longer legs fall back to driving where there is no public transport. */
export type LegMode = "walk" | "transit";

export interface Leg {
  from: StoredEntry["placeId"];
  to: StoredEntry["placeId"];
  mode: LegMode;
  /** ISO time. Public transport depends on it. */
  departure: string;
}

export interface Route {
  mode: LegMode | "drive";
  minutes: number;
  /** Only for public transport. */
  rides?: Ride[];
}

/** "none" when there is no way to get there, "failed" when it could not be looked up. */
export type RouteResult = Route | "none" | "failed";

/** Most legs one request may ask for. Each one is billed, and can take two lookups. */
export const LEGS_PER_REQUEST = 30;
