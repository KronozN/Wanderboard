import { NextResponse } from "next/server";
import { apiRoute } from "@/lib/http";
import { geocode } from "@/lib/providers/photon";

const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 80;
const LIMIT = { perClient: 60, total: 300 };

export const GET = apiRoute(LIMIT, async (req) => {
  const query = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  const isSearchable =
    query.length >= MIN_QUERY_LENGTH && query.length <= MAX_QUERY_LENGTH;
  const results = isSearchable ? await geocode(query) : [];
  return NextResponse.json({ results });
});
