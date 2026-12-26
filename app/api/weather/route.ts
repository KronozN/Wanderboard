import { NextResponse } from "next/server";
import { apiRoute, coordinateParams } from "@/lib/http";
import { weatherProvider } from "@/lib/providers";

const LIMIT = { perClient: 30, total: 300 };

export const GET = apiRoute(LIMIT, async (req) =>
  NextResponse.json(await weatherProvider.forecast(coordinateParams(req))),
);
