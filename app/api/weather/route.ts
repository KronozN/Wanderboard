import { NextRequest, NextResponse } from "next/server";
import { coordinateParams, errorResponse } from "@/lib/http";
import { weatherProvider } from "@/lib/providers";

export async function GET(req: NextRequest) {
  try {
    return NextResponse.json(
      await weatherProvider.forecast(coordinateParams(req)),
    );
  } catch (error) {
    return errorResponse(error);
  }
}
