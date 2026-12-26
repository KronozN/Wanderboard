import { NextRequest, NextResponse } from "next/server";
import { coordinateParams, errorResponse } from "@/lib/http";
import { eventProviders } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/types";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 31;
const MAX_COUNTRY_LENGTH = 80;

function dateRangeParams(params: URLSearchParams) {
  const start = params.get("start") ?? "";
  const end = params.get("end") ?? "";
  const isValid =
    ISO_DATE.test(start) &&
    ISO_DATE.test(end) &&
    start <= end &&
    !(Date.parse(end) - Date.parse(start) > MAX_RANGE_DAYS * MS_PER_DAY);
  if (!isValid)
    throw new ProviderError(
      `Invalid date range (max ${MAX_RANGE_DAYS} days)`,
      400,
    );
  return { start, end };
}

export async function GET(req: NextRequest) {
  try {
    const params = req.nextUrl.searchParams;
    const { start, end } = dateRangeParams(params);
    const country = (params.get("country") ?? "").slice(0, MAX_COUNTRY_LENGTH);
    const where = { ...coordinateParams(req), country };

    // One provider failing should not hide the others' events.
    const results = await Promise.allSettled(
      eventProviders.map((provider) => provider.between(where, start, end)),
    );
    const events = results.flatMap((result) =>
      result.status === "fulfilled" ? result.value : [],
    );
    const warnings = results.flatMap((result, i) =>
      result.status === "rejected"
        ? [`Events from ${eventProviders[i].name} could not be checked.`]
        : [],
    );
    return NextResponse.json({ events, warnings });
  } catch (error) {
    return errorResponse(error);
  }
}
