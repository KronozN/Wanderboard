import type { Leg, Route } from "../route";
import { googleKey } from "./googleKey";
import { requestJson } from "./request";
import type { RoutesProvider } from "./types";

const URL = "https://routes.googleapis.com/directions/v2:computeRoutes";
const FIELD_MASK = "routes.duration,routes.legs.steps.travelMode";
const TRAVEL_MODES: Record<Route["mode"], string> = {
  walk: "WALK",
  transit: "TRANSIT",
  drive: "DRIVE",
};

interface GoogleRoute {
  /** Such as "754s". */
  duration?: string;
  legs?: { steps?: { travelMode?: string }[] }[];
}

const usesTransit = ({ legs = [] }: GoogleRoute) =>
  legs.some(({ steps = [] }) =>
    steps.some((step) => step.travelMode === TRAVEL_MODES.transit),
  );

async function findRoute(
  { from, to, departure }: Leg,
  mode: Route["mode"],
): Promise<Route | null> {
  const { body } = await requestJson<{ routes?: GoogleRoute[] }>(
    "Google Routes",
    URL,
    {
      method: "POST",
      cache: "no-store", // Google's terms don't allow travel times to be stored
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": googleKey(),
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify({
        origin: { placeId: from },
        destination: { placeId: to },
        travelMode: TRAVEL_MODES[mode],
        // Driving with a departure time would add live traffic, at twice the price.
        ...(mode === "transit" && { departureTime: departure }),
      }),
    },
  );
  const route = body.routes?.[0];
  const seconds = parseFloat(route?.duration ?? "");
  if (!route || Number.isNaN(seconds)) return null;
  // Without a service Google answers with a long walk, which nobody asked for.
  if (mode === "transit" && !usesTransit(route)) return null;
  return { mode, minutes: Math.ceil(seconds / 60) };
}

export const googleRoutes: RoutesProvider = {
  name: "Google Routes",
  route: async (leg) =>
    (await findRoute(leg, leg.mode)) ?? (await findRoute(leg, "drive")),
};
