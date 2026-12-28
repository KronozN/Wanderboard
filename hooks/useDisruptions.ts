import { useEffect, useMemo, useState } from "react";
import { fetchDisruptions, isAbortError } from "@/lib/client";
import type { Disruption, DisruptionSearch } from "@/lib/disruption";
import { disruptionsOn } from "@/lib/engine/disruptions";
import { isRoute, legsOf } from "@/lib/routes";
import type { RouteResult } from "@/lib/route";
import type { Trip } from "@/lib/types";

const FAILED: DisruptionSearch = {
  disruptions: [],
  sources: [],
  warnings: ["Transport disruptions couldn't be checked."],
};

interface DisruptionsInput {
  trip: Trip;
  today: string;
  routes: Map<string, RouteResult>;
  timeZone?: string;
}

/** Finds disruptions to the trip's rides on public transport. Changes nothing. */
export function useDisruptions({
  trip,
  today,
  routes,
  timeZone,
}: DisruptionsInput) {
  const [search, setSearch] = useState<DisruptionSearch | null>(null);
  const { lat, lng } = trip.location;
  const hasRides = [...routes.values()].some(
    (route) => isRoute(route) && !!route.rides,
  );

  useEffect(() => {
    if (!hasRides) return;
    const controller = new AbortController();
    fetchDisruptions({ lat, lng }, controller.signal)
      .then(setSearch)
      .catch((e) => {
        if (!isAbortError(e)) setSearch(FAILED);
      });
    return () => controller.abort();
  }, [hasRides, lat, lng]);

  const byLeg = useMemo(() => {
    const found = new Map<string, Disruption[]>();
    if (!search) return found;
    for (const { key, travelAt } of legsOf(trip, today, timeZone)) {
      const route = routes.get(key);
      if (!isRoute(route) || !route.rides) continue;
      const disruptions = disruptionsOn(
        {
          rides: route.rides,
          departure: travelAt,
          minutes: route.minutes,
          wheelchair: trip.wheelchair,
        },
        search.disruptions,
      );
      if (disruptions.length) found.set(key, disruptions);
    }
    return found;
  }, [search, trip, today, timeZone, routes]);

  return { byLeg, search };
}
