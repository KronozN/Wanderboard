import type { Place, Trip, TripDay, Vibe, VersionSummary } from "./types";

// How trips, saved places and feedback are kept, in the browser and in the database. Google's terms allow place IDs to be stored,
// but not names, ratings, hours or photos. So an entry holds an ID and the traveller's own data, and the details are
// looked up when a trip is opened. Travel times are left out for the same reason.

export const PLACE_ID = /^[\w-]{1,300}$/;

export interface PlaceRef {
  placeId: string;
  /** The search that found the place, which is ours and not Google's. */
  vibe: Vibe;
}
export interface SavedPlace extends PlaceRef {
  /** The destination it was found under. */
  where: string;
}

/** Whether a place suited the traveller. */
export interface PlaceFeedback extends PlaceRef {
  liked: boolean;
}

export interface StoredEntry extends PlaceRef {
  id: string;
  start: number;
  dur: number;
  lockedAt?: number;
  booking?: string;
  notes?: string;
  done?: boolean;
  reportedClosed?: boolean;
}
export interface StoredDay {
  date: string;
  entries: StoredEntry[];
}
export interface StoredTrip extends Omit<
  Trip,
  "id" | "rev" | "updatedAt" | "versions" | "days"
> {
  days: StoredDay[];
}

export interface TripListing extends StoredTrip {
  id: string;
  rev: number;
  updatedAt: string;
}
export interface SavedTrip extends TripListing {
  /** Newest first. */
  versions: VersionSummary[];
}

export interface StoredVersion extends VersionSummary {
  days: StoredDay[];
}
/** A trip to add, with any earlier versions it already has. */
export interface NewTrip {
  id: string;
  rev: number;
  trip: StoredTrip;
  versions: StoredVersion[];
}
export interface TripUpdate {
  /** The revision the edit started from. */
  rev: number;
  trip: StoredTrip;
  /** Keeps the days being replaced as an earlier version under this label. */
  versionLabel?: string;
}
export interface TripRestore {
  rev: number;
  versionRev: number;
}

/** Older versions are dropped. */
export const MAX_VERSIONS = 50;
export const RESTORE_LABEL = "Before restoring an earlier plan";

export const toPlaceRef = ({ id, vibe }: Place): PlaceRef => ({
  placeId: id,
  vibe,
});

export const toStoredDay = ({
  date,
  entries,
}: Pick<TripDay, "date" | "entries">): StoredDay => ({
  date,
  entries: entries.map(({ place, travel, ...own }) => ({
    ...own,
    ...toPlaceRef(place),
  })),
});

/** Leaves out place details and festivals, which are looked up again when the trip is opened. */
export function toStoredTrip(trip: Trip): StoredTrip {
  const { id, rev, updatedAt, versions, days, ...own } = trip;
  return { ...own, days: days.map(toStoredDay) };
}

export const toNewTrip = (trip: Trip): NewTrip => ({
  id: trip.id,
  rev: trip.rev,
  trip: toStoredTrip(trip),
  versions: [],
});
