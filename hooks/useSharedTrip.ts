import { useCallback, useEffect, useState } from "react";
import { errorMessage, RequestError } from "@/lib/client";
import { openDays } from "@/lib/openTrip";
import { fetchSharedTrip, type SharedTrip } from "@/lib/sharedTrip";
import type { TripDay } from "@/lib/types";

export interface OpenedSharedTrip extends Omit<SharedTrip, "days"> {
  days: TripDay[];
  warnings: string[];
}

/** Loads the trip behind a link. */
export function useSharedTrip(token: string) {
  const [trip, setTrip] = useState<OpenedSharedTrip | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setError("");
    try {
      const shared = await fetchSharedTrip(token);
      setTrip({ ...shared, ...(await openDays(shared)) });
    } catch (e) {
      if (e instanceof RequestError && e.status === 404) setMissing(true);
      else setError(errorMessage(e));
    }
  }, [token]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { trip, missing, error, reload };
}
