import { NextResponse } from "next/server";
import { z } from "zod";
import { apiRoute, jsonBody } from "@/lib/http";
import { routesProvider } from "@/lib/providers";
import { LEGS_PER_REQUEST, type RouteResult } from "@/lib/route";
import { placeIdSchema } from "@/lib/server/tripSchema";

/** Each leg asked for is a billed request. */
const LIMIT = { perClient: 20, total: 60 };

const bodySchema = z.object({
  legs: z
    .array(
      z.object({
        from: placeIdSchema,
        to: placeIdSchema,
        mode: z.enum(["walk", "transit"]),
        departure: z.iso.datetime(),
      }),
    )
    .min(1)
    .max(LEGS_PER_REQUEST),
});

/** One result for each leg, in the same order. A leg that fails doesn't stop the others. */
export const POST = apiRoute(LIMIT, async (req) => {
  const { legs } = await jsonBody(req, bodySchema);
  const results = await Promise.all(
    legs.map((leg): Promise<RouteResult> =>
      routesProvider.route(leg).then(
        (route) => route ?? "none",
        () => "failed",
      ),
    ),
  );
  return NextResponse.json({ results });
});
