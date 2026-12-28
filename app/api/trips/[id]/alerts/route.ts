import { z } from "zod";
import { jsonBody } from "@/lib/http";
import { accountRoute, pathId } from "@/lib/server/accountRoute";
import { getDb } from "@/lib/server/db";
import { hasAlerts, setAlerts } from "@/lib/server/tripAlerts";

interface Params {
  id: string;
}

const bodySchema = z.object({ on: z.boolean() });

export const GET = accountRoute<Params>(async (_req, userId, { id }) => ({
  on: await hasAlerts(getDb(), userId, pathId(id)),
}));

export const PUT = accountRoute<Params>(async (req, userId, { id }) => {
  const { on } = await jsonBody(req, bodySchema);
  await setAlerts(getDb(), userId, pathId(id), on);
  return { on };
});
