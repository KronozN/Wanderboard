import { z } from "zod";
import { jsonBody } from "@/lib/http";
import { accountRoute } from "@/lib/server/accountRoute";
import { getDb } from "@/lib/server/db";
import { createTrip, listTrips } from "@/lib/server/trips";
import { storedTripSchema } from "@/lib/storedTrip";

const newTripSchema = z.object({ id: z.uuid(), trip: storedTripSchema });

export const GET = accountRoute((_req, userId) => listTrips(getDb(), userId));

export const POST = accountRoute(async (req, userId) => {
  const { id, trip } = await jsonBody(req, newTripSchema);
  return createTrip(getDb(), userId, id, trip);
});
