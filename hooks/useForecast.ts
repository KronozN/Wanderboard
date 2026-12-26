import { useEffect, useState } from "react";
import { fetchForecast, isAbortError } from "@/lib/client";
import type { Coordinates } from "@/lib/geo";
import type { Forecast } from "@/lib/types";

export function useForecast({ lat, lng }: Coordinates) {
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchForecast({ lat, lng }, controller.signal)
      .then(setForecast)
      .catch((e) => {
        if (!isAbortError(e))
          setError(
            "Forecast unavailable right now, so weather isn't being checked.",
          );
      });
    return () => controller.abort();
  }, [lat, lng]);

  return { forecast, error };
}
