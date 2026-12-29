import { z } from "zod";
import { jsonBody } from "@/lib/http";
import { accountRoute, pathId } from "@/lib/server/accountRoute";
import { getDb } from "@/lib/server/db";
import { giveFeedback, removeFeedback } from "@/lib/server/feedback";
import { placeIdSchema } from "@/lib/server/tripSchema";
import { VIBES } from "@/lib/types";

interface Params {
  placeId: string;
}
const feedbackSchema = z.object({ vibe: z.enum(VIBES), liked: z.boolean() });

export const PUT = accountRoute<Params>(async (req, userId, params) => {
  const placeId = pathId(params.placeId, placeIdSchema);
  const answer = await jsonBody(req, feedbackSchema);
  await giveFeedback(getDb(), userId, { placeId, ...answer });
});

export const DELETE = accountRoute<Params>((_req, userId, params) =>
  removeFeedback(getDb(), userId, pathId(params.placeId, placeIdSchema)),
);
