import { NextRequest, NextResponse } from "next/server";
import type { Coordinates } from "./geo";
import { ProviderError } from "./providers/types";

export function numberParam(
  req: NextRequest,
  key: string,
  min: number,
  max: number,
): number {
  const value = Number(req.nextUrl.searchParams.get(key));
  if (!Number.isFinite(value) || value < min || value > max)
    throw new ProviderError(`Invalid "${key}"`, 400);
  return value;
}

export const coordinateParams = (req: NextRequest): Coordinates => ({
  lat: numberParam(req, "lat", -90, 90),
  lng: numberParam(req, "lng", -180, 180),
});

/** Provider errors carry a message that is safe to show. Anything else is hidden. */
export function errorResponse(error: unknown) {
  const { message, status } =
    error instanceof ProviderError
      ? error
      : new ProviderError("Unexpected server error", 500);
  return NextResponse.json({ error: message }, { status });
}
