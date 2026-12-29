import type {
  NewTrip,
  PlaceFeedback,
  SavedPlace,
  SavedTrip,
  TripListing,
  TripRestore,
  TripUpdate,
} from "./storedTrip";

export interface Library {
  trips: TripListing[];
  saved: SavedPlace[];
  feedback: PlaceFeedback[];
}

/** Somewhere trips, saved places and feedback are kept: this browser, or an account. Every method rejects when it fails. */
export interface Backend {
  load(): Promise<Library>;
  /** null when there is no such trip. */
  getTrip(id: string): Promise<SavedTrip | null>;
  /** Adding a trip that is already there changes nothing. */
  createTrip(trip: NewTrip): Promise<void>;
  /** Rejects with ConflictError when the trip has changed since the revision given. Returns the new revision. */
  updateTrip(id: string, update: TripUpdate): Promise<number>;
  /** Puts back an earlier version's days, keeping the current ones as a version. */
  restoreTrip(id: string, restore: TripRestore): Promise<void>;
  deleteTrip(id: string): Promise<void>;
  savePlace(place: SavedPlace): Promise<void>;
  unsavePlace(placeId: string): Promise<void>;
  /** Replaces any earlier answer about the same place. */
  giveFeedback(feedback: PlaceFeedback): Promise<void>;
  removeFeedback(placeId: string): Promise<void>;
  clearFeedback(): Promise<void>;
}

export class ConflictError extends Error {
  constructor() {
    super("This trip was changed somewhere else.");
  }
}
