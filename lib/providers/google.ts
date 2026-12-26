import { MINUTES_PER_DAY, MINUTES_PER_WEEK } from "../engine/time";
import type { Coordinates } from "../geo";
import {
  VIBES,
  type Exposure,
  type Place,
  type PriceLevel,
  type Vibe,
} from "../types";
import { ProviderError, type PlacesProvider } from "./types";

const API_URL = "https://places.googleapis.com/v1";
const SEARCH_TIMEOUT_MS = 10000;
const PHOTO_TIMEOUT_MS = 8000;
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
const FIELD_MASK = [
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
]
  .map((field) => `places.${field}`)
  .join(",");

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
  location?: { latitude: number; longitude: number };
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

/** null when the place lacks the basics, or has too few reviews to trust its rating. */
function toPlace(
  result: GooglePlace,
  vibe: Vibe,
  fetchedAt: string,
): Place | null {
  const { rating, location, primaryType, businessStatus } = result;
  const name = result.displayName?.text;
  const reviews = result.userRatingCount ?? 0;
  if (!rating || !name || !location || reviews < MIN_REVIEWS) return null;

  const photo = result.photos?.[0];
  return {
    id: result.id,
    name,
    vibe,
    rating,
    reviews,
    ratingSource: "stars",
    priceLevel: PRICE_LEVELS[result.priceLevel ?? ""],
    blurb:
      result.editorialSummary?.text ?? (primaryType ?? "").replace(/_/g, " "),
    lat: location.latitude,
    lng: location.longitude,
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

function apiKey(): string {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key)
    throw new ProviderError(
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
  const response = await fetch(`${API_URL}/places:searchNearby`, {
    method: "POST",
    cache: "no-store", // Google's terms limit caching of Places content
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": FIELD_MASK,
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
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ProviderError(
      `Google Places: ${body?.error?.message ?? response.status}`,
    );
  }
  const fetchedAt = new Date().toISOString();
  const { places = [] }: { places?: GooglePlace[] } = await response.json();
  return places.flatMap((result) => toPlace(result, vibe, fetchedAt) ?? []);
}

export const google: PlacesProvider = {
  name: "google",
  async nearby(centre, radiusKm) {
    const key = apiKey();
    // One request per vibe (20 results each), so the vibe filter works without guessing from type lists.
    const searches = await Promise.allSettled(
      VIBES.map((vibe) => searchByVibe(vibe, centre, radiusKm, key)),
    );
    const places = searches.flatMap((search) =>
      search.status === "fulfilled" ? search.value : [],
    );
    const failed = searches.find((search) => search.status === "rejected");
    // Some results are better than none, so fail only when every search came back empty.
    if (failed && !places.length)
      throw failed.reason instanceof ProviderError
        ? failed.reason
        : new ProviderError("Google Places did not respond");

    const seen = new Set<string>();
    return places.filter(({ id }) => !seen.has(id) && seen.add(id));
  },
  async photoUrl(name) {
    const params = "maxWidthPx=640&skipHttpRedirect=true";
    const response = await fetch(`${API_URL}/${name}/media?${params}`, {
      headers: { "X-Goog-Api-Key": apiKey() },
      cache: "no-store",
      signal: AbortSignal.timeout(PHOTO_TIMEOUT_MS),
    });
    if (!response.ok) throw new ProviderError("Photo unavailable", 404);
    return (await response.json()).photoUri;
  },
};
