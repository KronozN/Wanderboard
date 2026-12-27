import { useCallback, useEffect, useState } from "react";
import { useLibrary } from "@/components/LibraryProvider";
import { errorMessage } from "@/lib/client";
import { resolvePlaces } from "@/lib/places";
import type { SavedPlace } from "@/lib/storedTrip";
import type { Place } from "@/lib/types";

export interface SavedPlaceDetails extends SavedPlace {
  place: Place;
}

/** The saved places with their details, which are looked up on each visit. null while loading. */
export function useSavedPlaces() {
  const { library } = useLibrary();
  const saved = library?.saved;
  const [places, setPlaces] = useState<SavedPlaceDetails[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!saved) return;
    setError("");
    try {
      const details = await resolvePlaces(saved);
      setPlaces(
        saved.map((item) => ({ ...item, place: details.get(item.placeId)! })),
      );
    } catch (e) {
      setError(errorMessage(e));
    }
  }, [saved]);
  useEffect(() => {
    load();
  }, [load]);

  return { places, error, reload: load };
}
