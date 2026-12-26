import type { Coordinates } from "./geo";
import type { Festival, Forecast, Location, Place } from "./types";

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
): Promise<Place[]> {
  const params = new URLSearchParams({
    ...near(centre),
    radius: String(radiusKm),
  });
  const { places } = await getJSON<{ places: Place[] }>(
    `/api/places?${params}`,
    signal,
  );
  return places;
}

export async function fetchFestivals(
  { country, ...centre }: Location,
  start: string,
  end: string,
): Promise<Festival[]> {
  const params = new URLSearchParams({ ...near(centre), country, start, end });
  const { events } = await getJSON<{ events: Festival[] }>(
    `/api/events?${params}`,
  );
  return events;
}

export const fetchForecast = (where: Coordinates, signal?: AbortSignal) =>
  getJSON<Forecast>(`/api/weather?${new URLSearchParams(near(where))}`, signal);
