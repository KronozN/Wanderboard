import type { Exposure, Place, Vibe } from "../types";
import { PlacesProvider, ProviderError } from "./types";

const MIN_REVIEWS = 50; // hides places with too few reviews for the rating to mean much
const GROUPS: Record<Vibe, string[]> = {
  food: ["restaurant", "cafe"],
  nature: ["park", "national_park"],
  culture: ["museum", "art_gallery", "church", "hindu_temple", "mosque", "synagogue"],
  city: ["tourist_attraction", "amusement_park", "aquarium", "zoo", "shopping_mall"],
};
const PRICE: Record<string, 0 | 1 | 2 | 3 | 4> = { PRICE_LEVEL_FREE: 0, PRICE_LEVEL_INEXPENSIVE: 1, PRICE_LEVEL_MODERATE: 2, PRICE_LEVEL_EXPENSIVE: 3, PRICE_LEVEL_VERY_EXPENSIVE: 4 };
const FIELDS = ["id", "displayName", "rating", "userRatingCount", "primaryType", "types", "location", "editorialSummary", "priceLevel", "regularOpeningHours.periods", "accessibilityOptions", "shortFormattedAddress", "businessStatus", "photos"].map(f => `places.${f}`).join(",");

const OUTDOOR = /(^|_)(park|garden|beach|zoo|hiking_area|marina|plaza|playground|farm)$/;
const INDOOR = /(museum|gallery|church|temple|mosque|synagogue|aquarium|mall|restaurant|cafe|library|theater|cinema)/;
/** From the primary type only. Generic types such as tourist_attraction stay "unknown". */
export const exposureOf = (type = ""): Exposure => (OUTDOOR.test(type) ? "outdoor" : INDOOR.test(type) ? "indoor" : "unknown");
const VISIT: [RegExp, number][] = [[/amusement_park/, 240], [/zoo|national_park/, 180], [/museum|aquarium/, 120], [/gallery|park|garden|mall|beach/, 90], [/cafe|church|temple|mosque|synagogue/, 45]];
const visitMins = (type = "") => VISIT.find(([r]) => r.test(type))?.[1] ?? 75;

export function toHours(periods?: any[]): [number, number][] | undefined {
  if (!periods?.length) return undefined;
  if (periods.some(p => !p.close)) return [[0, 14 * 1440]]; // always open
  const at = (x: any) => (x.day ?? 0) * 1440 + (x.hour ?? 0) * 60 + (x.minute ?? 0);
  return periods.map(p => { const o = at(p.open), c = at(p.close); return [o, c > o ? c : c + 7 * 1440]; });
}
const apiKey = () => {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) throw new ProviderError("GOOGLE_PLACES_API_KEY is not set. Enable Places API (New) in Google Cloud and add the key to .env.local.", 503);
  return key;
};

async function search(vibe: Vibe, lat: number, lng: number, radiusM: number, key: string): Promise<Place[]> {
  const res = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
    method: "POST",
    cache: "no-store", // Google's terms limit caching of Places content
    signal: AbortSignal.timeout(10000),
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS },
    body: JSON.stringify({
      includedTypes: GROUPS[vibe], maxResultCount: 20, rankPreference: "POPULARITY",
      locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius: radiusM } },
    }),
  });
  if (!res.ok) {
    const msg = (await res.json().catch(() => null))?.error?.message;
    throw new ProviderError(`Google Places: ${msg ?? res.status}`);
  }
  const fetchedAt = new Date().toISOString();
  return ((await res.json()).places ?? []).flatMap((x: any): Place[] => {
    if (!x.rating || !(x.userRatingCount >= MIN_REVIEWS) || !x.displayName?.text || !x.location) return [];
    const ph = x.photos?.[0], author = ph?.authorAttributions?.[0];
    return [{
      id: x.id, name: x.displayName.text, vibe, rating: x.rating, reviews: x.userRatingCount, ratingSource: "stars",
      priceLevel: PRICE[x.priceLevel],
      blurb: x.editorialSummary?.text ?? (x.primaryType ?? "").replace(/_/g, " "),
      lat: x.location.latitude, lng: x.location.longitude,
      address: x.shortFormattedAddress,
      exposure: exposureOf(x.primaryType), visitMins: visitMins(x.primaryType),
      hours: toHours(x.regularOpeningHours?.periods),
      wheelchair: x.accessibilityOptions?.wheelchairAccessibleEntrance,
      photo: ph && { name: ph.name, by: author?.displayName ?? "", byUri: author?.uri },
      closed: x.businessStatus ? x.businessStatus !== "OPERATIONAL" : undefined,
      fetchedAt,
    }];
  });
}

export const google: PlacesProvider = {
  name: "google",
  async nearby(lat, lng, radiusKm) {
    const key = apiKey();
    // One request per vibe (20 results each), so the vibe filter works without guessing from type lists.
    const out = await Promise.allSettled((Object.keys(GROUPS) as Vibe[]).map(v => search(v, lat, lng, radiusKm * 1000, key)));
    const ok = out.flatMap(r => (r.status === "fulfilled" ? r.value : []));
    const failed = out.find(r => r.status === "rejected");
    if (failed && !ok.length) throw failed.reason instanceof ProviderError ? failed.reason : new ProviderError("Google Places did not respond");
    const seen = new Set<string>();
    return ok.filter(p => !seen.has(p.id) && seen.add(p.id));
  },
  async photoUrl(name) {
    const res = await fetch(`https://places.googleapis.com/v1/${name}/media?maxWidthPx=640&skipHttpRedirect=true`, { headers: { "X-Goog-Api-Key": apiKey() }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new ProviderError("Photo unavailable", 404);
    return (await res.json()).photoUri;
  },
};
