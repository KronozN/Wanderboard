import { useEffect, useState } from "react";
import { errorMessage, fetchPlaces, isAbortError } from "@/lib/client";
import type { Location, Place } from "@/lib/types";

const DEBOUNCE_MS = 400; // the radius slider fires many changes
const NO_PLACES: Place[] = [];

/** Loads the places around a location. Results for a previous location are never returned. */
export function usePlaces(location: Location | null, radius: number) {
  const [result, setResult] = useState({ location, places: NO_PLACES });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!location) return;
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const places = await fetchPlaces(location, radius, controller.signal);
        setResult({ location, places });
      } catch (e) {
        if (isAbortError(e)) return;
        setError(errorMessage(e));
        setResult({ location, places: NO_PLACES });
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

  const places = result.location === location ? result.places : NO_PLACES;
  return { places, loading, error };
}
