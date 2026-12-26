import { useCallback, useRef } from "react";
import { fetchPlaces } from "@/lib/client";
import type { Place, Trip } from "@/lib/types";

/** Returns a loader that fetches the places around a trip once, on first use. Each fetch is billed. */
export function useNearbyPlaces({ location, radius }: Trip) {
  const cache = useRef<Place[] | null>(null);
  const { lat, lng } = location;
  return useCallback(
    async () => (cache.current ??= await fetchPlaces({ lat, lng }, radius)),
    [lat, lng, radius],
  );
}
