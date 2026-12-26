import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/http";
import { geocode } from "@/lib/providers/photon";

const MIN_QUERY_LENGTH = 2;
const MAX_QUERY_LENGTH = 80;

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (query.length < MIN_QUERY_LENGTH || query.length > MAX_QUERY_LENGTH)
    return NextResponse.json({ results: [] });
  try {
    return NextResponse.json({ results: await geocode(query) });
  } catch (error) {
    return errorResponse(error);
  }
}
