import { accountRoute } from "@/lib/server/accountRoute";
import { getDb } from "@/lib/server/db";
import { listSavedPlaces } from "@/lib/server/savedPlaces";

export const GET = accountRoute((_req, userId) =>
  listSavedPlaces(getDb(), userId),
);
