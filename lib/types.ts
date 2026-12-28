import type { Style } from "./cost";

export const VIBES = ["food", "nature", "culture", "city"] as const;
export type Vibe = (typeof VIBES)[number];
export type PriceLevel = 0 | 1 | 2 | 3 | 4;
export type Pace = "relaxed" | "balanced" | "intensive";
/** "unknown" is a real answer: never treat it as indoor or outdoor. */
export type Exposure = "indoor" | "outdoor" | "unknown";

export interface Location {
  id: string;
  label: string;
  lat: number;
  lng: number;
  country: string;
}

export interface Place {
  id: string;
  name: string;
  vibe: Vibe;
  rating: number;
  reviews: number;
  ratingSource: "stars" | "popularity";
  blurb: string;
  lat: number;
  lng: number;
  priceLevel?: PriceLevel;
  address?: string;
  exposure: Exposure;
  visitMins: number; // our estimate by place type, not provider data
  /** Open periods as [open, close] minutes from Sunday 00:00 local time. undefined = not published. */
  hours?: [number, number][];
  /** undefined = not published, which is not the same as inaccessible. */
  wheelchair?: boolean;
  photo?: { name: string; by: string; byUri?: string };
  closed?: boolean; // provider reports it temporarily or permanently closed
  fetchedAt: string;
}

// recurring=true: from/to are "MM-DD" and this year's dates are NOT verified. Otherwise full "YYYY-MM-DD".
export interface Festival {
  name: string;
  venue: string;
  from: string;
  to: string;
  blurb: string;
  recurring: boolean;
  /** Where it is held. Left out for festivals celebrated across the whole country. */
  at?: { lat: number; lng: number };
  url?: string;
  source?: string;
  checkedAt?: string;
}

/** Results from a source, with a warning for each part that is missing. */
export interface PlaceSearch {
  places: Place[];
  warnings: string[];
}
export interface EventSearch {
  events: Festival[];
  warnings: string[];
}

export interface Entry {
  id: string;
  place: Place;
  start: number; // minutes from midnight, derived by reflow() unless locked or done
  dur: number;
  travel: number; // minutes from the previous entry: a real route when known, else our estimate
  lockedAt?: number;
  booking?: string;
  notes?: string;
  done?: boolean;
  reportedClosed?: boolean;
}
export interface TripDay {
  date: string;
  entries: Entry[];
  festivals: Festival[];
}
/** A trip's days as they were before an accepted change or a restore. The days themselves stay in storage. */
export interface VersionSummary {
  /** The trip's revision when it had those days. */
  rev: number;
  at: string;
  label: string;
}
export interface Trip {
  id: string;
  name: string;
  location: Location;
  radius: number;
  style: Style;
  pace: Pace;
  vibes: Vibe[];
  wheelchair: boolean;
  travellers: number;
  budget?: number; // USD per person, whole trip. Hard limit for suggested swaps.
  /** What the traveller should know about how the plan was made. */
  planNotes?: string[];
  days: TripDay[];
  rev: number; // bumped on every save; used for optimistic concurrency
  updatedAt: string;
  versions: VersionSummary[]; // newest first
}

export interface HourWeather {
  h: number; // hour of the day, 0–23
  prob: number; // chance of rain, percent
  mm: number;
  code: number; // WMO weather code
  gust: number; // km/h
}
export interface Forecast {
  days: Record<string, HourWeather[]>;
  /** Dates with hours that lack a rain or wind figure. Those count as dry and calm. */
  incompleteDates?: string[];
  /** Where the forecast is for, such as "Australia/Sydney". */
  timeZone?: string;
  source: string;
  sourceUrl?: string;
  fetchedAt: string;
}
