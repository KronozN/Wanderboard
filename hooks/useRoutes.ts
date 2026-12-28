import { useEffect, useMemo, useState } from "react";
import { withTravelTimes } from "@/lib/engine/edit";
import { legsOf, resolveRoutes, travelTimeFrom } from "@/lib/routes";
import type { RouteResult } from "@/lib/route";
import type { Trip } from "@/lib/types";

/** Waits for a pause in editing, because every new leg is a billed lookup. */
const PAUSE_MS = 800;

interface RoutesInput {
  trip: Trip;
  today: string;
  /** False while the time zone is still being looked up. */
  isReady: boolean;
  timeZone?: string;
}

interface Found {
  /** The legs these are the routes of. */
  keys: string;
  routes: Map<string, RouteResult>;
}

/** Replaces the trip's estimated travel times with real ones as they arrive. Start times don't change. */
export function useRoutes({ trip, today, isReady, timeZone }: RoutesInput) {
  const [found, setFound] = useState<Found>({ keys: "", routes: new Map() });
  const { routes } = found;
  const legs = useMemo(
    () => legsOf(trip, today, timeZone),
    [trip, today, timeZone],
  );
  const keys = legs.map(({ key }) => key).join();

  useEffect(() => {
    if (!isReady || !legs.length) return;
    let isCurrent = true;
    const timer = setTimeout(async () => {
      const routes = await resolveRoutes(legs);
      if (isCurrent) setFound({ keys, routes });
    }, PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
    // Only new pairs of places need a lookup, not every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady, keys]);

  const travel = useMemo(() => travelTimeFrom(routes), [routes]);
  const routedTrip = useMemo(
    () => ({ ...trip, days: withTravelTimes(trip.days, travel) }),
    [trip, travel],
  );
  return {
    trip: routedTrip,
    routes,
    travel,
    /** True while some times are still estimates, which are too rough to warn about. */
    isChecking: keys !== found.keys && legs.length > 0,
  };
}
