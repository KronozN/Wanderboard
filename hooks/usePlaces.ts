import { useEffect, useState } from "react";
import { errorMessage, isAbortError } from "@/lib/client";
import { searchNearby } from "@/lib/places";
import type { Location, PlaceSearch } from "@/lib/types";

const DEBOUNCE_MS = 400; // the radius slider fires many changes
const NOTHING_FOUND: PlaceSearch = { places: [], warnings: [] };

/** Loads the places around a location. Results for a previous location are never returned. */
export function usePlaces(location: Location | null, radius: number) {
  const [result, setResult] = useState({ location, search: NOTHING_FOUND });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!location) return;
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const search = await searchNearby(
          { centre: location, radius },
          controller.signal,
        );
        setResult({ location, search });
      } catch (e) {
        if (isAbortError(e)) return;
        setError(errorMessage(e));
        setResult({ location, search: NOTHING_FOUND });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    const timer = setTimeout(load, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [location, radius]);

  const { places, warnings } =
    result.location === location ? result.search : NOTHING_FOUND;
  return { places, warnings, loading, error };
}
