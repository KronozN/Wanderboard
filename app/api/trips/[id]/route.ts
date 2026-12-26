import { z } from "zod";
import { jsonBody } from "@/lib/http";
import { accountRoute, pathId } from "@/lib/server/accountRoute";
import { getDb } from "@/lib/server/db";
import { deleteTrip, getTrip, updateTrip } from "@/lib/server/trips";
import { storedTripSchema } from "@/lib/storedTrip";

interface Params {
  id: string;
}
const updateSchema = z.object({
  rev: z.number().int(),
  trip: storedTripSchema,
  versionLabel: z.string().min(1).max(120).optional(),
});

export const GET = accountRoute<Params>((_req, userId, { id }) =>
  getTrip(getDb(), userId, pathId(id)),
);

export const PUT = accountRoute<Params>(async (req, userId, { id }) =>
  updateTrip(getDb(), userId, pathId(id), await jsonBody(req, updateSchema)),
);

export const DELETE = accountRoute<Params>((_req, userId, { id }) =>
  deleteTrip(getDb(), userId, pathId(id)),
);
