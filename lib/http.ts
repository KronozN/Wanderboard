import { NextRequest, NextResponse } from "next/server";
import type { Coordinates } from "./geo";
import { ProviderError } from "./providers/types";
import { createRateLimiter, type RateLimit } from "./rateLimit";

/** The number in a query parameter. A missing or blank one is invalid, not zero. */
export function numberParam(
  req: NextRequest,
  key: string,
  min: number,
  max: number,
): number {
  const text = req.nextUrl.searchParams.get(key)?.trim();
  const value = text ? Number(text) : NaN;
  if (!Number.isFinite(value) || value < min || value > max)
    throw new ProviderError(`Invalid "${key}"`, 400);
  return value;
}

export const coordinateParams = (req: NextRequest): Coordinates => ({
  lat: numberParam(req, "lat", -90, 90),
  lng: numberParam(req, "lng", -180, 180),
});

/** Provider errors carry a message that is safe to show. Anything else is logged and hidden. */
function errorResponse(error: unknown) {
  if (error instanceof ProviderError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  console.error(error);
  return NextResponse.json(
    { error: "Unexpected server error" },
    { status: 500 },
  );
}

/** The last address is the one our own proxy added. Earlier ones come from the client and can be faked. */
const clientAddress = (req: NextRequest) =>
  req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";

/** Wraps an API handler with a rate limit and error responses. */
export function apiRoute(
  limit: RateLimit,
  handler: (req: NextRequest) => Promise<Response>,
) {
  const secondsToWait = createRateLimiter(limit);
  return async (req: NextRequest): Promise<Response> => {
    const wait = secondsToWait(clientAddress(req));
    if (wait)
      return NextResponse.json(
        { error: `Too many requests. Try again in ${wait} seconds.` },
        { status: 429, headers: { "Retry-After": String(wait) } },
      );
    try {
      return await handler(req);
    } catch (error) {
      return errorResponse(error);
    }
  };
}
