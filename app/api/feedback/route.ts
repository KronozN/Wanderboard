import { accountRoute } from "@/lib/server/accountRoute";
import { getDb } from "@/lib/server/db";
import { clearFeedback, listFeedback } from "@/lib/server/feedback";

export const GET = accountRoute((_req, userId) =>
  listFeedback(getDb(), userId),
);

export const DELETE = accountRoute((_req, userId) =>
  clearFeedback(getDb(), userId),
);
