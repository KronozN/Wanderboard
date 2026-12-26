import type { Location } from "../types";
import { ProviderError } from "./types";

const CACHE_SECONDS = 24 * 60 * 60;

interface PhotonFeature {
  properties?: {
    osm_type?: string;
    osm_id?: number;
    name?: string;
    state?: string;
    country?: string;
  };
  geometry: { coordinates: [lng: number, lat: number] };
}

function toLocation(
  { properties = {}, geometry }: PhotonFeature,
  index: number,
): Location {
  const { osm_type, osm_id, name, state, country } = properties;
  const [lng, lat] = geometry.coordinates;
  return {
    id: `${osm_type ?? "x"}${osm_id ?? index}`,
    label: [...new Set([name, state, country].filter(Boolean))].join(", "),
    lat,
    lng,
    country: country ?? "",
  };
}

// Photon (OpenStreetMap) geocoder. The public instance is fair-use only; self-host or switch to Mapbox/Google for heavy traffic.
export async function geocode(query: string): Promise<Location[]> {
  const params = new URLSearchParams({ q: query, limit: "6", lang: "en" });
  const response = await fetch(`https://photon.komoot.io/api/?${params}`, {
    next: { revalidate: CACHE_SECONDS },
  });
  if (!response.ok)
    throw new ProviderError(`Search service returned ${response.status}`);
  const { features = [] }: { features?: PhotonFeature[] } =
    await response.json();
  return features.map(toLocation);
}
