import type { Coordinates } from "./geo";
import type { PlaceDetails } from "./placeDetails";
import type { DisruptionSearch } from "./disruption";
import type { Leg, RouteResult } from "./route";
import type { EventSearch, Forecast, Location, PlaceSearch } from "./types";

/** The server's own message, with its HTTP status. */
export class RequestError extends Error {
  constructor(
    message: string,
    public status: number,
    /** Better Auth's name for the problem. */
    public code?: string,
  ) {
    super(message);
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
}

export async function requestJSON<T>(
  url: string,
  { method, body, signal }: RequestOptions = {},
): Promise<T> {
  const response = await fetch(url, {
    method,
    signal,
    ...(body !== undefined && {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new RequestError(
      result?.error ?? result?.message ?? "Request failed",
      response.status,
      result?.code,
    );
  return result;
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
  const { results } = await requestJSON<{ results: Location[] }>(
    `/api/geocode?${params}`,
    { signal },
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
  return requestJSON<PlaceSearch>(`/api/places?${params}`, { signal });
}

/** Places that no longer exist are left out. */
export async function fetchPlaceDetails(
  ids: string[],
): Promise<PlaceDetails[]> {
  const { places } = await requestJSON<{ places: PlaceDetails[] }>(
    `/api/places/details?ids=${ids.join()}`,
  );
  return places;
}

/** Never rejects: a plan is still useful without festivals, as long as the traveller is told. */
export async function fetchFestivals(
  { country, ...centre }: Location,
  start: string,
  end: string,
): Promise<EventSearch> {
  const params = new URLSearchParams({ ...near(centre), country, start, end });
  return requestJSON<EventSearch>(`/api/events?${params}`).catch(() => ({
    events: [],
    warnings: ["Festivals could not be checked."],
  }));
}

export const fetchForecast = (where: Coordinates, signal?: AbortSignal) =>
  requestJSON<Forecast>(`/api/weather?${new URLSearchParams(near(where))}`, {
    signal,
  });

/** One result for each leg, in the same order. */
export async function fetchRoutes(legs: Leg[]): Promise<RouteResult[]> {
  const { results } = await requestJSON<{ results: RouteResult[] }>(
    "/api/routes",
    { method: "POST", body: { legs } },
  );
  return results;
}

export const fetchDisruptions = (
  { lat, lng }: Coordinates,
  signal?: AbortSignal,
) =>
  requestJSON<DisruptionSearch>(`/api/disruptions?lat=${lat}&lng=${lng}`, {
    signal,
  });
