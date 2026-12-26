import { z } from "zod";
import { jsonBody } from "@/lib/http";
import { accountRoute, pathId } from "@/lib/server/accountRoute";
import { getDb } from "@/lib/server/db";
import { restoreTrip } from "@/lib/server/trips";

const restoreSchema = z.object({
  rev: z.number().int(),
  versionRev: z.number().int(),
});

export const POST = accountRoute<{ id: string }>(async (req, userId, { id }) =>
  restoreTrip(getDb(), userId, pathId(id), await jsonBody(req, restoreSchema)),
);
