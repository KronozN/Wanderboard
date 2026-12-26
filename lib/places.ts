import { fetchPlaceDetails, fetchPlaces } from "./client";
import type { Coordinates } from "./geo";
import { PLACES_PER_REQUEST } from "./placeDetails";
import type { PlaceRef } from "./storedTrip";
import type { Place, PlaceSearch } from "./types";

// Place details for this tab, kept in memory only: Google doesn't allow them to be stored, and each lookup is billed.

const FRESH_MS = 60 * 60 * 1000;
/** Billed requests in one search around a point. Looking up fewer places than this one by one is cheaper. */
const REQUESTS_PER_SEARCH = 4;

interface Area {
  centre: Coordinates;
  radius: number;
}

/** Timed by this device's clock, which may disagree with the provider's. */
const places = new Map<string, { place: Place; at: number }>();
const searches = new Map<string, { search: PlaceSearch; at: number }>();

const isFresh = (time: number) => Date.now() - time < FRESH_MS;

function remember(found: Place[]): void {
  for (const place of found) places.set(place.id, { place, at: Date.now() });
}

function recall({ placeId, vibe }: PlaceRef): Place | undefined {
  const known = places.get(placeId);
  return known && isFresh(known.at) ? { ...known.place, vibe } : undefined;
}

/** The places around a point. Reuses a recent search, unless part of it was missing. */
export async function searchNearby(
  { centre, radius }: Area,
  signal?: AbortSignal,
): Promise<PlaceSearch> {
  const key = [centre.lat, centre.lng, radius].join();
  const previous = searches.get(key);
  if (previous && isFresh(previous.at)) return previous.search;

  const search = await fetchPlaces(centre, radius, signal);
  remember(search.places);
  if (!search.warnings.length) searches.set(key, { search, at: Date.now() });
  return search;
}

/** Stands in for a place Google no longer has, so that it is flagged and can be swapped. */
const gonePlace = (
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

const NOWHERE = { lat: 0, lng: 0 };

/** Finds the details of stored places, by id. `area` is where most of them are, if they are together. */
export async function resolvePlaces(
  refs: PlaceRef[],
  area?: Area,
): Promise<Map<string, Place>> {
  const unknownIds = () => [
    ...new Set(
      refs.filter((ref) => !recall(ref)).map(({ placeId }) => placeId),
    ),
  ];
  // Most of a trip's places come from one search around its centre. The rest are looked up below, even if this fails.
  if (area && unknownIds().length > REQUESTS_PER_SEARCH)
    await searchNearby(area).catch(() => {});

  const ids = unknownIds();
  for (let i = 0; i < ids.length; i += PLACES_PER_REQUEST) {
    const chunk = ids.slice(i, i + PLACES_PER_REQUEST);
    const vibeOf = new Map(refs.map((ref) => [ref.placeId, ref.vibe]));
    const found = await fetchPlaceDetails(chunk);
    remember(found.map((place) => ({ ...place, vibe: vibeOf.get(place.id)! })));
  }
  return new Map(
    refs.map((ref) => [
      ref.placeId,
      recall(ref) ?? gonePlace(ref, area?.centre ?? NOWHERE),
    ]),
  );
}
