import type { Ride } from "../disruption";
import { isCoordinates } from "../geo";
import type { Leg, Route } from "../route";
import { googleKey } from "./googleKey";
import { requestJson } from "./request";
import type { RoutesProvider } from "./types";

const URL = "https://routes.googleapis.com/directions/v2:computeRoutes";
const TRANSIT_DETAILS = "routes.legs.steps.transitDetails";
const FIELD_MASK = [
  "routes.duration",
  "routes.legs.steps.travelMode",
  `${TRANSIT_DETAILS}.transitLine.name`,
  `${TRANSIT_DETAILS}.transitLine.nameShort`,
  `${TRANSIT_DETAILS}.stopDetails.departureStop.location`,
  `${TRANSIT_DETAILS}.stopDetails.arrivalStop.location`,
].join();
const TRAVEL_MODES: Record<Route["mode"], string> = {
  walk: "WALK",
  transit: "TRANSIT",
  drive: "DRIVE",
};

interface GoogleStop {
  location?: { latLng?: { latitude?: number; longitude?: number } };
}
interface GoogleStep {
  travelMode?: string;
  transitDetails?: {
    transitLine?: { name?: string; nameShort?: string };
    stopDetails?: { departureStop?: GoogleStop; arrivalStop?: GoogleStop };
  };
}
interface GoogleRoute {
  /** Such as "754s". */
  duration?: string;
  legs?: { steps?: GoogleStep[] }[];
}

function toRide({ transitDetails = {} }: GoogleStep): Ride {
  const { transitLine = {}, stopDetails = {} } = transitDetails;
  const positions = [stopDetails.departureStop, stopDetails.arrivalStop].map(
    (stop) => ({
      lat: stop?.location?.latLng?.latitude,
      lng: stop?.location?.latLng?.longitude,
    }),
  );
  return {
    line: [transitLine.nameShort, transitLine.name].flatMap(
      (name) => name || [],
    ),
    stops: positions.filter(isCoordinates),
  };
}

const ridesOn = ({ legs = [] }: GoogleRoute): Ride[] =>
  legs
    .flatMap(({ steps = [] }) => steps)
    .filter(({ travelMode }) => travelMode === TRAVEL_MODES.transit)
    .map(toRide);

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
  const minutes = Math.ceil(seconds / 60);
  if (mode !== "transit") return { mode, minutes };

  const rides = ridesOn(route);
  // Without a service Google answers with a long walk, which nobody asked for.
  return rides.length ? { mode, minutes, rides } : null;
}

export const googleRoutes: RoutesProvider = {
  name: "Google Routes",
  route: async (leg) =>
    (await findRoute(leg, leg.mode)) ?? (await findRoute(leg, "drive")),
};
