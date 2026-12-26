import { isCoordinates } from "../geo";
import type { Location } from "../types";
import { requestJson } from "./request";

const PUBLIC_SERVER = "https://photon.komoot.io";
const CACHE_SECONDS = 24 * 60 * 60;

interface PhotonFeature {
  properties?: {
    osm_type?: string;
    osm_id?: number;
    name?: string;
    state?: string;
    country?: string;
  };
  geometry?: { coordinates?: [lng: number, lat: number] };
}

/** Empty when the result has no usable position. */
function toLocations(
  { properties = {}, geometry }: PhotonFeature,
  index: number,
): Location[] {
  const { osm_type, osm_id, name, state, country } = properties;
  const [lng, lat] = geometry?.coordinates ?? [];
  const position = { lat, lng };
  if (!isCoordinates(position)) return [];
  return [
    {
      id: `${osm_type ?? "x"}${osm_id ?? index}`,
      label: [...new Set([name, state, country].filter(Boolean))].join(", "),
      ...position,
      country: country ?? "",
    },
  ];
}

// Photon (OpenStreetMap) geocoder. The public server is for occasional use: set PHOTON_URL to your own for real traffic.
export async function geocode(query: string): Promise<Location[]> {
  const server = process.env.PHOTON_URL || PUBLIC_SERVER;
  const params = new URLSearchParams({ q: query, limit: "6", lang: "en" });
  const { body } = await requestJson<{ features?: PhotonFeature[] }>(
    "Destination search",
    `${server}/api/?${params}`,
    { next: { revalidate: CACHE_SECONDS } },
  );
  return (body.features ?? []).flatMap(toLocations);
}
