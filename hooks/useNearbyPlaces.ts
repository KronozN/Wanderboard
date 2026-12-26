import { useCallback, useRef } from "react";
import { fetchPlaces } from "@/lib/client";
import type { PlaceSearch, Trip } from "@/lib/types";

/** Returns a loader that fetches the places around a trip on first use. Each fetch is billed, so only an incomplete one is repeated. */
export function useNearbyPlaces({ location, radius }: Trip) {
  const cache = useRef<PlaceSearch | null>(null);
  const { lat, lng } = location;
  return useCallback(async () => {
    if (cache.current) return cache.current;
    const search = await fetchPlaces({ lat, lng }, radius);
    if (!search.warnings.length) cache.current = search;
    return search;
  }, [lat, lng, radius]);
}
