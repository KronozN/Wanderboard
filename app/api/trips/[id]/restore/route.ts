import { jsonBody } from "@/lib/http";
import { accountRoute, pathId } from "@/lib/server/accountRoute";
import { getDb } from "@/lib/server/db";
import { restoreTrip } from "@/lib/server/trips";
import { tripRestoreSchema } from "@/lib/server/tripSchema";

export const POST = accountRoute<{ id: string }>(async (req, userId, { id }) =>
  restoreTrip(
    getDb(),
    userId,
    pathId(id),
    await jsonBody(req, tripRestoreSchema),
  ),
);
