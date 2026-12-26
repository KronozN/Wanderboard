import { NextResponse, type NextRequest } from "next/server";
import { z, type ZodType } from "zod";
import { PublicError } from "../errors";
import { apiRoute } from "../http";
import { requireUserId } from "./auth";

const LIMIT = { perClient: 120, total: 3000 };

interface Context<Params> {
  params: Promise<Params>;
}

/** Wraps a handler that needs a signed-in user. Responses are private, so they are never cached. */
export const accountRoute = <Params = unknown>(
  handler: (
    req: NextRequest,
    userId: string,
    params: Params,
  ) => Promise<unknown>,
) =>
  apiRoute<Context<Params>>(LIMIT, async (req, { params }) => {
    const userId = await requireUserId(req);
    const body = await handler(req, userId, await params);
    return NextResponse.json(body ?? null, {
      headers: { "Cache-Control": "private, no-store" },
    });
  });

/** Checks an id from the address. One that can't exist is simply not found. */
export function pathId(value: string, schema: ZodType<string> = z.uuid()) {
  const result = schema.safeParse(value);
  if (!result.success) throw new PublicError("Not found", 404);
  return result.data;
}
