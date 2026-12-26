import { NextRequest, NextResponse } from "next/server";
import { coordinateParams, errorResponse, numberParam } from "@/lib/http";
import { placesProvider } from "@/lib/providers";

export async function GET(req: NextRequest) {
  try {
    const centre = coordinateParams(req);
    const radiusKm = numberParam(req, "radius", 1, 50);
    const places = await placesProvider.nearby(centre, radiusKm);
    return NextResponse.json({ places });
  } catch (error) {
    return errorResponse(error);
  }
}
