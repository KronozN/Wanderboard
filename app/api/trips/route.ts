import { jsonBody } from "@/lib/http";
import { accountRoute } from "@/lib/server/accountRoute";
import { getDb } from "@/lib/server/db";
import { createTrip, listTrips } from "@/lib/server/trips";
import { newTripSchema } from "@/lib/server/tripSchema";

export const GET = accountRoute((_req, userId) => listTrips(getDb(), userId));

export const POST = accountRoute(async (req, userId) =>
  createTrip(getDb(), userId, await jsonBody(req, newTripSchema)),
);
