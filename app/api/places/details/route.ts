import { NextResponse } from "next/server";
import { PublicError } from "@/lib/errors";
import { apiRoute } from "@/lib/http";
import { PLACES_PER_REQUEST } from "@/lib/placeDetails";
import { placesProvider } from "@/lib/providers";
import { PLACE_ID } from "@/lib/storedTrip";

/** Each place asked for is a billed request. */
const LIMIT = { perClient: 20, total: 60 };

/** Details for `?ids=a,b,c`. Places that no longer exist are left out. */
export const GET = apiRoute(LIMIT, async (req) => {
  const ids = [
    ...new Set((req.nextUrl.searchParams.get("ids") ?? "").split(",")),
  ];
  if (ids.length > PLACES_PER_REQUEST || !ids.every((id) => PLACE_ID.test(id)))
    throw new PublicError('Invalid "ids"', 400);
  return NextResponse.json({ places: await placesProvider.details(ids) });
});
