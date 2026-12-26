import { NextResponse } from "next/server";
import { isIsoDate, tripLength } from "@/lib/engine/time";
import { apiRoute, coordinateParams } from "@/lib/http";
import { eventProviders } from "@/lib/providers";
import { ProviderError } from "@/lib/providers/types";

const MAX_RANGE_DAYS = 31;
const MAX_COUNTRY_LENGTH = 80;
const LIMIT = { perClient: 30, total: 200 };

function dateRangeParams(params: URLSearchParams) {
  const start = params.get("start") ?? "";
  const end = params.get("end") ?? "";
  const isValid =
    isIsoDate(start) &&
    isIsoDate(end) &&
    start <= end &&
    tripLength(start, end) <= MAX_RANGE_DAYS;
  if (!isValid)
    throw new ProviderError(
      `Invalid date range (max ${MAX_RANGE_DAYS} days)`,
      400,
    );
  return { start, end };
}

export const GET = apiRoute(LIMIT, async (req) => {
  const params = req.nextUrl.searchParams;
  const { start, end } = dateRangeParams(params);
  const country = (params.get("country") ?? "").slice(0, MAX_COUNTRY_LENGTH);
  const where = { ...coordinateParams(req), country };

  // One provider failing should not hide the others' events.
  const results = await Promise.allSettled(
    eventProviders.map((provider) => provider.between(where, start, end)),
  );
  const searches = results.map((result, i) =>
    result.status === "fulfilled"
      ? result.value
      : {
          events: [],
          warnings: [
            `Events from ${eventProviders[i].name} could not be checked.`,
          ],
        },
  );
  return NextResponse.json({
    events: searches.flatMap(({ events }) => events),
    warnings: searches.flatMap(({ warnings }) => warnings),
  });
});
