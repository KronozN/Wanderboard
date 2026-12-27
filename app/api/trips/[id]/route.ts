import { jsonBody } from "@/lib/http";
import { accountRoute, pathId } from "@/lib/server/accountRoute";
import { getDb } from "@/lib/server/db";
import { deleteTrip, getTrip, updateTrip } from "@/lib/server/trips";
import { tripUpdateSchema } from "@/lib/server/tripSchema";

interface Params {
  id: string;
}

export const GET = accountRoute<Params>((_req, userId, { id }) =>
  getTrip(getDb(), userId, pathId(id)),
);

export const PUT = accountRoute<Params>(async (req, userId, { id }) =>
  updateTrip(
    getDb(),
    userId,
    pathId(id),
    await jsonBody(req, tripUpdateSchema),
  ),
);

export const DELETE = accountRoute<Params>((_req, userId, { id }) =>
  deleteTrip(getDb(), userId, pathId(id)),
);
