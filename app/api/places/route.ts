import { NextResponse } from "next/server";
import { apiRoute, coordinateParams, numberParam } from "@/lib/http";
import { placesProvider } from "@/lib/providers";

/** Each request is several billed searches. */
const LIMIT = { perClient: 20, total: 100 };

export const GET = apiRoute(LIMIT, async (req) => {
  const centre = coordinateParams(req);
  const radiusKm = numberParam(req, "radius", 1, 50);
  return NextResponse.json(await placesProvider.nearby(centre, radiusKm));
});
