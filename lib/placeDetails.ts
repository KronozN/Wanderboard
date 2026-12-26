import type { Place } from "./types";

/** A place looked up by its id, which doesn't say what search it came from. */
export type PlaceDetails = Omit<Place, "vibe">;

/** Most places one request may ask for. Each one is billed. */
export const PLACES_PER_REQUEST = 40;
