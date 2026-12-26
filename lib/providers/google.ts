import { MINUTES_PER_DAY, MINUTES_PER_WEEK } from "../engine/time";
import { isCoordinates, type Coordinates } from "../geo";
import type { PlaceDetails } from "../placeDetails";
import {
  VIBES,
  type Exposure,
  type Place,
  type PriceLevel,
  type Vibe,
} from "../types";
import { requestJson, UpstreamError } from "./request";
import { PublicError } from "../errors";
import { type PlacesProvider } from "./types";

const API_URL = "https://places.googleapis.com/v1";
const MIN_REVIEWS = 50; // hides places with too few reviews for the rating to mean much
const DEFAULT_VISIT_MINUTES = 75;

const TYPES_BY_VIBE: Record<Vibe, string[]> = {
  food: ["restaurant", "cafe"],
  nature: ["park", "national_park"],
  culture: [
    "museum",
    "art_gallery",
    "church",
    "hindu_temple",
    "mosque",
    "synagogue",
  ],
  city: [
    "tourist_attraction",
    "amusement_park",
    "aquarium",
    "zoo",
    "shopping_mall",
  ],
};
const PRICE_LEVELS: Record<string, PriceLevel> = {
  PRICE_LEVEL_FREE: 0,
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
};
const PLACE_FIELDS = [
  "id",
  "displayName",
  "rating",
  "userRatingCount",
  "primaryType",
  "types",
  "location",
  "editorialSummary",
  "priceLevel",
  "regularOpeningHours.periods",
  "accessibilityOptions",
  "shortFormattedAddress",
  "businessStatus",
  "photos",
];
const SEARCH_FIELD_MASK = PLACE_FIELDS.map((field) => `places.${field}`).join();

const OUTDOOR =
  /(^|_)(park|garden|beach|zoo|hiking_area|marina|plaza|playground|farm)$/;
const INDOOR =
  /(museum|gallery|church|temple|mosque|synagogue|aquarium|mall|restaurant|cafe|library|theater|cinema)/;
/** The first match wins, so specific types come before general ones. */
const VISIT_MINUTES: [type: RegExp, minutes: number][] = [
  [/amusement_park/, 240],
  [/zoo|national_park/, 180],
  [/museum|aquarium/, 120],
  [/gallery|park|garden|mall|beach/, 90],
  [/cafe|church|temple|mosque|synagogue/, 45],
];

interface GoogleTime {
  day?: number;
  hour?: number;
  minute?: number;
}
interface GooglePeriod {
  open: GoogleTime;
  close?: GoogleTime;
}
interface GooglePlace {
  id: string;
  displayName?: { text?: string };
  rating?: number;
  userRatingCount?: number;
  primaryType?: string;
  location?: { latitude?: number; longitude?: number };
  editorialSummary?: { text?: string };
  priceLevel?: string;
  regularOpeningHours?: { periods?: GooglePeriod[] };
  accessibilityOptions?: { wheelchairAccessibleEntrance?: boolean };
  shortFormattedAddress?: string;
  businessStatus?: string;
  photos?: {
    name: string;
    authorAttributions?: { displayName?: string; uri?: string }[];
  }[];
}

/** From the primary type only. Generic types such as tourist_attraction stay "unknown". */
export function exposureOf(type = ""): Exposure {
  if (OUTDOOR.test(type)) return "outdoor";
  if (INDOOR.test(type)) return "indoor";
  return "unknown";
}

const visitMinutes = (type = "") =>
  VISIT_MINUTES.find(([pattern]) => pattern.test(type))?.[1] ??
  DEFAULT_VISIT_MINUTES;

const minuteOfWeek = ({ day = 0, hour = 0, minute = 0 }: GoogleTime) =>
  day * MINUTES_PER_DAY + hour * 60 + minute;

export function toHours(periods?: GooglePeriod[]): Place["hours"] {
  if (!periods?.length) return undefined;
  const hours: [number, number][] = [];
  for (const { open, close } of periods) {
    // Google leaves out the closing time of a place that is always open.
    if (!close) return [[0, 2 * MINUTES_PER_WEEK]];
    const opens = minuteOfWeek(open);
    const closes = minuteOfWeek(close);
    hours.push([opens, closes > opens ? closes : closes + MINUTES_PER_WEEK]);
  }
  return hours;
}

function toPhoto(photo: NonNullable<GooglePlace["photos"]>[number]) {
  const author = photo.authorAttributions?.[0];
  return {
    name: photo.name,
    by: author?.displayName ?? "",
    byUri: author?.uri,
  };
}

/** null when the place lacks a name or a position. */
function toDetails(
  result: GooglePlace,
  fetchedAt: string,
): PlaceDetails | null {
  const { rating = 0, location, primaryType, businessStatus } = result;
  const name = result.displayName?.text;
  const reviews = result.userRatingCount ?? 0;
  const position = { lat: location?.latitude, lng: location?.longitude };
  if (!name || !isCoordinates(position)) return null;

  const photo = result.photos?.[0];
  return {
    id: result.id,
    name,
    rating,
    reviews,
    ratingSource: "stars",
    priceLevel: PRICE_LEVELS[result.priceLevel ?? ""],
    blurb:
      result.editorialSummary?.text ?? (primaryType ?? "").replace(/_/g, " "),
    ...position,
    address: result.shortFormattedAddress,
    exposure: exposureOf(primaryType),
    visitMins: visitMinutes(primaryType),
    hours: toHours(result.regularOpeningHours?.periods),
    wheelchair: result.accessibilityOptions?.wheelchairAccessibleEntrance,
    photo: photo && toPhoto(photo),
    closed: businessStatus ? businessStatus !== "OPERATIONAL" : undefined,
    fetchedAt,
  };
}

/** Only places with enough reviews to trust the rating are suggested. */
const isWellReviewed = ({ rating, reviews }: PlaceDetails) =>
  rating > 0 && reviews >= MIN_REVIEWS;

function apiKey(): string {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key)
    throw new PublicError(
      "GOOGLE_PLACES_API_KEY is not set. Enable Places API (New) in Google Cloud and add the key to .env.local.",
      503,
    );
  return key;
}

async function searchByVibe(
  vibe: Vibe,
  { lat, lng }: Coordinates,
  radiusKm: number,
  key: string,
): Promise<Place[]> {
  const { body, fetchedAt } = await requestJson<{ places?: GooglePlace[] }>(
    "Google Places",
    `${API_URL}/places:searchNearby`,
    {
      method: "POST",
      cache: "no-store", // Google's terms limit caching of Places content
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": SEARCH_FIELD_MASK,
      },
      body: JSON.stringify({
        includedTypes: TYPES_BY_VIBE[vibe],
        maxResultCount: 20,
        rankPreference: "POPULARITY",
        locationRestriction: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: radiusKm * 1000,
          },
        },
      }),
    },
  );
  return (body.places ?? [])
    .flatMap((result) => toDetails(result, fetchedAt) ?? [])
    .filter(isWellReviewed)
    .map((details) => ({ ...details, vibe }));
}

/** null when Google no longer has the place. */
async function lookUp(id: string, key: string): Promise<PlaceDetails | null> {
  try {
    const { body, fetchedAt } = await requestJson<GooglePlace>(
      "Google Places",
      `${API_URL}/places/${id}`,
      {
        cache: "no-store",
        headers: {
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask": PLACE_FIELDS.join(),
        },
      },
    );
    // Google can answer with a newer id. Trips know the place by the one they asked for.
    return toDetails({ ...body, id }, fetchedAt);
  } catch (error) {
    if (error instanceof UpstreamError && error.upstreamStatus === 404)
      return null;
    throw error;
  }
}

export const google: PlacesProvider = {
  name: "google",
  async nearby(centre, radiusKm) {
    const key = apiKey();
    // One request per vibe (20 results each), so the vibe filter works without guessing from type lists.
    const searches = await Promise.allSettled(
      VIBES.map((vibe) => searchByVibe(vibe, centre, radiusKm, key)),
    );
    const found = searches.flatMap((search) =>
      search.status === "fulfilled" ? search.value : [],
    );
    const failed = searches.find((search) => search.status === "rejected");
    // Some results are better than none, so fail only when every search came back empty.
    if (failed && !found.length) throw failed.reason;

    const missing = VIBES.filter((_, i) => searches[i].status === "rejected");
    const seen = new Set<string>();
    return {
      places: found.filter(({ id }) => !seen.has(id) && seen.add(id)),
      warnings: missing.length
        ? [
            `Google didn't return ${missing.join(" or ")} places this time, so some are missing.`,
          ]
        : [],
    };
  },
  async details(ids) {
    const key = apiKey();
    const found = await Promise.all(ids.map((id) => lookUp(id, key)));
    return found.filter((place) => place !== null);
  },
  async photoUrl(name) {
    const params = "maxWidthPx=640&skipHttpRedirect=true";
    const { body } = await requestJson<{ photoUri: string }>(
      "Google Places",
      `${API_URL}/${name}/media?${params}`,
      { headers: { "X-Goog-Api-Key": apiKey() }, cache: "no-store" },
    );
    return body.photoUri;
  },
};
