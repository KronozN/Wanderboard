import { useEffect, useState } from "react";
import { errorMessage, isAbortError, searchDestinations } from "@/lib/client";
import type { Location } from "@/lib/types";

const DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 2;

/** Suggests destinations while the user types. Pass enabled=false once one is chosen. */
export function useDestinationSearch(query: string, enabled: boolean) {
  const [suggestions, setSuggestions] = useState<Location[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled || query.length < MIN_QUERY_LENGTH) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const search = async () => {
      try {
        const results = await searchDestinations(query, controller.signal);
        setSuggestions(results);
        setError(
          results.length
            ? ""
            : `No place called "${query}" found. Try just the city name.`,
        );
      } catch (e) {
        if (!isAbortError(e)) setError(errorMessage(e));
      }
    };
    const timer = setTimeout(search, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, enabled]);

  return { suggestions, error };
}
