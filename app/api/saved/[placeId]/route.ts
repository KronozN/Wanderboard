import { z } from "zod";
import { jsonBody } from "@/lib/http";
import { accountRoute, pathId } from "@/lib/server/accountRoute";
import { getDb } from "@/lib/server/db";
import { savePlace, unsavePlace } from "@/lib/server/savedPlaces";
import { placeIdSchema } from "@/lib/server/tripSchema";
import { VIBES } from "@/lib/types";

interface Params {
  placeId: string;
}
const savedSchema = z.object({
  vibe: z.enum(VIBES),
  where: z.string().min(1).max(300),
});

export const PUT = accountRoute<Params>(async (req, userId, params) => {
  const placeId = pathId(params.placeId, placeIdSchema);
  const details = await jsonBody(req, savedSchema);
  await savePlace(getDb(), userId, { placeId, ...details });
});

export const DELETE = accountRoute<Params>((_req, userId, params) =>
  unsavePlace(getDb(), userId, pathId(params.placeId, placeIdSchema)),
);
