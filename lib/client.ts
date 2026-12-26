import type { Coordinates } from "./geo";
import type { EventSearch, Forecast, Location, PlaceSearch } from "./types";

async function getJSON<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? "Request failed");
  return body;
}

export const isAbortError = (error: unknown) =>
  error instanceof Error && error.name === "AbortError";

export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const near = ({ lat, lng }: Coordinates) => ({
  lat: String(lat),
  lng: String(lng),
});

export async function searchDestinations(
  query: string,
  signal?: AbortSignal,
): Promise<Location[]> {
  const params = new URLSearchParams({ q: query });
  const { results } = await getJSON<{ results: Location[] }>(
    `/api/geocode?${params}`,
    signal,
  );
  return results;
}

export async function fetchPlaces(
  centre: Coordinates,
  radiusKm: number,
  signal?: AbortSignal,
): Promise<PlaceSearch> {
  const params = new URLSearchParams({
    ...near(centre),
    radius: String(radiusKm),
  });
  return getJSON<PlaceSearch>(`/api/places?${params}`, signal);
}

/** Never rejects: a plan is still useful without festivals, as long as the traveller is told. */
export async function fetchFestivals(
  { country, ...centre }: Location,
  start: string,
  end: string,
): Promise<EventSearch> {
  const params = new URLSearchParams({ ...near(centre), country, start, end });
  return getJSON<EventSearch>(`/api/events?${params}`).catch(() => ({
    events: [],
    warnings: ["Festivals could not be checked."],
  }));
}

export const fetchForecast = (where: Coordinates, signal?: AbortSignal) =>
  getJSON<Forecast>(`/api/weather?${new URLSearchParams(near(where))}`, signal);
