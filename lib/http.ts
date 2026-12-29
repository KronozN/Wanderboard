import { NextRequest, NextResponse } from "next/server";
import type { ZodType } from "zod";
import type { Coordinates } from "./geo";
import { PublicError } from "./errors";
import { createRateLimiter, type RateLimit } from "./rateLimit";
import { reportError } from "./server/report";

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
    throw new PublicError(`Invalid "${key}"`, 400);
  return value;
}

export const coordinateParams = (req: NextRequest): Coordinates => ({
  lat: numberParam(req, "lat", -90, 90),
  lng: numberParam(req, "lng", -180, 180),
});

const TOO_MUCH_DATA = "That is too much data";

/** Public errors carry a message that is safe to show. Anything else is reported and hidden. */
function errorResponse(error: unknown) {
  if (error instanceof PublicError)
    return NextResponse.json(
      { error: error.message },
      { status: error.status },
    );
  reportError(error);
  return NextResponse.json(
    { error: "Unexpected server error" },
    { status: 500 },
  );
}

/** The last address is the one our own proxy added. Earlier ones come from the client and can be faked. */
const clientAddress = (req: NextRequest) =>
  req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";

/** More than the longest trip with all its earlier versions. */
const MAX_BODY_BYTES = 5_000_000;

const isTooLarge = (req: NextRequest) =>
  Number(req.headers.get("content-length")) > MAX_BODY_BYTES;

/** Wraps an API handler with a rate limit, a size limit and error responses. */
export function apiRoute<Context = unknown>(
  limit: RateLimit,
  handler: (req: NextRequest, context: Context) => Promise<Response>,
) {
  const secondsToWait = createRateLimiter(limit);
  // Next always passes a context. It is optional here so that routes without one are easy to call in tests.
  return async (req: NextRequest, context?: Context): Promise<Response> => {
    const wait = secondsToWait(clientAddress(req));
    if (wait)
      return NextResponse.json(
        { error: `Too many requests. Try again in ${wait} seconds.` },
        { status: 429, headers: { "Retry-After": String(wait) } },
      );
    try {
      if (isTooLarge(req)) throw new PublicError(TOO_MUCH_DATA, 413);
      return await handler(req, context as Context);
    } catch (error) {
      return errorResponse(error);
    }
  };
}

const MAX_BODY_CHARACTERS = 500_000;

/**
 * Reads and checks a JSON body, dropping fields the schema doesn't know.
 * Requiring the JSON content type also stops other sites from posting forms with the visitor's cookies.
 */
export async function jsonBody<T>(
  req: NextRequest,
  schema: ZodType<T>,
): Promise<T> {
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    throw new PublicError("Send JSON", 415);
  const text = await req.text();
  if (text.length > MAX_BODY_CHARACTERS)
    throw new PublicError(TOO_MUCH_DATA, 413);

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new PublicError("Invalid JSON", 400);
  }
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  const [issue] = result.error.issues;
  throw new PublicError(`Invalid ${issue.path.join(".") || "request"}`, 400);
}
