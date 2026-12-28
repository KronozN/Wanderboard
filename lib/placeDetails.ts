import type { Coordinates } from "./geo";
import type { PlaceRef } from "./storedTrip";
import type { Place } from "./types";

/** A place looked up by its id, which doesn't say what search it came from. */
export type PlaceDetails = Omit<Place, "vibe">;

/** Most places one request may ask for. Each one is billed. */
export const PLACES_PER_REQUEST = 40;

/** Stands in for a place Google no longer has, so that it is flagged and can be swapped. */
export const gonePlace = (
  { placeId, vibe }: PlaceRef,
  position: Coordinates,
): Place => ({
  id: placeId,
  name: "A place Google no longer lists",
  vibe,
  rating: 0,
  reviews: 0,
  ratingSource: "stars",
  blurb: "",
  lat: position.lat,
  lng: position.lng,
  exposure: "unknown",
  visitMins: 60,
  closed: true,
  fetchedAt: new Date().toISOString(),
});
