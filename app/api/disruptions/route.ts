import { NextResponse } from "next/server";
import { apiRoute, coordinateParams } from "@/lib/http";
import { disruptionsProvider } from "@/lib/providers";

const LIMIT = { perClient: 30, total: 300 };

export const GET = apiRoute(LIMIT, async (req) =>
  NextResponse.json(await disruptionsProvider.near(coordinateParams(req))),
);
